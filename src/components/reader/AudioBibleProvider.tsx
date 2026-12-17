"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  fetchChapterAudioLinks,
  type BibleTranslationId,
} from "@/lib/bible/bible-api";
import {
  AUDIO_AUTO_ADVANCE_STORAGE_KEY,
  AUDIO_NARRATOR_STORAGE_KEY,
  AUDIO_RATE_STORAGE_KEY,
  getAdjacentChapter,
  getNextPlaybackRate,
  isValidPlaybackRate,
  selectPreferredAudioTrack,
  type AudioPlaybackRate,
} from "@/lib/bible/audio-bible";
import {
  safeGetStorageItem,
  safeSetStorageItem,
} from "@/lib/storage/safe-storage";
import AudioBibleMiniPlayer from "./AudioBibleMiniPlayer";

export interface ActiveAudioTrack {
  book: string;
  chapter: number;
  requestedTranslation: BibleTranslationId;
  audioTranslationId: BibleTranslationId;
  narratorKey: string;
  narratorLabel: string;
  url: string;
  availableNarrators: Array<{ key: string; label: string; url: string }>;
}

interface PlayChapterArgs {
  book: string;
  chapter: number;
  translation: BibleTranslationId;
  narratorKey?: string;
  autoPlay?: boolean;
}

interface AudioBibleContextValue {
  track: ActiveAudioTrack | null;
  isPlaying: boolean;
  isLoading: boolean;
  error: string | null;
  currentTime: number;
  duration: number;
  playbackRate: AudioPlaybackRate;
  autoAdvance: boolean;
  miniPlayerSuppressed: boolean;
  setMiniPlayerSuppressed: (suppressed: boolean) => void;
  playChapter: (args: PlayChapterArgs) => Promise<void>;
  togglePlayPause: () => Promise<void>;
  seekTo: (seconds: number) => void;
  skipBy: (deltaSeconds: number) => void;
  cyclePlaybackRate: () => void;
  setNarrator: (narratorKey: string) => void;
  toggleAutoAdvance: () => void;
  playNextChapter: () => Promise<void>;
  playPrevChapter: () => Promise<void>;
  closePlayer: () => void;
}

const AudioBibleContext = createContext<AudioBibleContextValue | null>(null);

export const AUDIO_CHAPTER_CHANGE_EVENT = "selah:audio-chapter-change";

export function useAudioBible(): AudioBibleContextValue {
  const ctx = useContext(AudioBibleContext);
  if (!ctx) {
    throw new Error("useAudioBible must be used inside AudioBibleProvider");
  }
  return ctx;
}

export default function AudioBibleProvider({
  children,
}: {
  children: ReactNode;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const requestIdRef = useRef(0);

  const [track, setTrack] = useState<ActiveAudioTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<AudioPlaybackRate>(() => {
    const saved = Number(safeGetStorageItem(AUDIO_RATE_STORAGE_KEY));
    return isValidPlaybackRate(saved) ? saved : 1;
  });
  const [preferredNarrator, setPreferredNarrator] = useState<string | null>(() =>
    safeGetStorageItem(AUDIO_NARRATOR_STORAGE_KEY)
  );
  const [autoAdvance, setAutoAdvance] = useState<boolean>(() => {
    const saved = safeGetStorageItem(AUDIO_AUTO_ADVANCE_STORAGE_KEY);
    return saved !== "false";
  });
  const [miniPlayerSuppressed, setMiniPlayerSuppressed] = useState(false);

  const trackRef = useRef<ActiveAudioTrack | null>(null);
  const autoAdvanceRef = useRef(autoAdvance);
  const playbackRateRef = useRef(playbackRate);
  const preferredNarratorRef = useRef(preferredNarrator);

  useEffect(() => {
    trackRef.current = track;
  }, [track]);

  useEffect(() => {
    autoAdvanceRef.current = autoAdvance;
  }, [autoAdvance]);

  useEffect(() => {
    playbackRateRef.current = playbackRate;
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  useEffect(() => {
    preferredNarratorRef.current = preferredNarrator;
  }, [preferredNarrator]);

  const ensureAudioElement = useCallback((): HTMLAudioElement | null => {
    if (typeof window === "undefined") return null;
    if (!audioRef.current) {
      const el = new Audio();
      el.preload = "metadata";
      el.playbackRate = playbackRateRef.current;
      audioRef.current = el;
    }
    return audioRef.current;
  }, []);

  const loadAndPlayTrack = useCallback(
    async (
      args: PlayChapterArgs,
      options?: { notifyReaderSync?: boolean }
    ) => {
      const audio = ensureAudioElement();
      if (!audio) return;

      const reqId = ++requestIdRef.current;
      setIsLoading(true);
      setError(null);

      const resolved = await fetchChapterAudioLinks(
        args.book,
        args.chapter,
        args.translation
      );
      if (reqId !== requestIdRef.current) return;

      if (!resolved) {
        setIsLoading(false);
        setIsPlaying(false);
        setError(`Audio isn't available for ${args.book} ${args.chapter} right now.`);
        return;
      }

      const chosen = selectPreferredAudioTrack(
        resolved.audioLinks,
        args.narratorKey ?? preferredNarratorRef.current
      );
      if (!chosen) {
        setIsLoading(false);
        setIsPlaying(false);
        setError(`Audio isn't available for ${args.book} ${args.chapter} right now.`);
        return;
      }

      const nextTrack: ActiveAudioTrack = {
        book: args.book,
        chapter: args.chapter,
        requestedTranslation: args.translation,
        audioTranslationId: resolved.audioTranslationId,
        narratorKey: chosen.narratorKey,
        narratorLabel: chosen.narratorLabel,
        url: chosen.url,
        availableNarrators: chosen.availableNarrators,
      };

      setTrack(nextTrack);
      trackRef.current = nextTrack;
      setCurrentTime(0);
      setDuration(0);

      audio.src = nextTrack.url;
      audio.playbackRate = playbackRateRef.current;
      audio.load();

      if (options?.notifyReaderSync && typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent(AUDIO_CHAPTER_CHANGE_EVENT, {
            detail: { book: nextTrack.book, chapter: nextTrack.chapter },
          })
        );
      }

      if (args.autoPlay === false) {
        if (reqId === requestIdRef.current) {
          setIsPlaying(false);
          setIsLoading(false);
        }
        return;
      }

      try {
        await audio.play();
        if (reqId === requestIdRef.current) {
          setIsPlaying(true);
          setIsLoading(false);
        }
      } catch {
        if (reqId === requestIdRef.current) {
          setIsPlaying(false);
          setIsLoading(false);
        }
      }
    },
    [ensureAudioElement]
  );

  const playChapter = useCallback(
    async (args: PlayChapterArgs) => {
      await loadAndPlayTrack(args);
    },
    [loadAndPlayTrack]
  );

  const playNextChapter = useCallback(async () => {
    const current = trackRef.current;
    if (!current) return;
    const next = getAdjacentChapter(current.book, current.chapter, "next");
    if (!next) {
      setIsPlaying(false);
      return;
    }
    await loadAndPlayTrack(
      {
        book: next.book,
        chapter: next.chapter,
        translation: current.requestedTranslation,
      },
      { notifyReaderSync: true }
    );
  }, [loadAndPlayTrack]);

  const playPrevChapter = useCallback(async () => {
    const current = trackRef.current;
    if (!current) return;
    const audio = audioRef.current;
    // If more than 4 seconds in, restart current chapter first
    if (audio && audio.currentTime > 4) {
      audio.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    const prev = getAdjacentChapter(current.book, current.chapter, "prev");
    if (!prev) {
      if (audio) {
        audio.currentTime = 0;
        setCurrentTime(0);
      }
      return;
    }
    await loadAndPlayTrack(
      {
        book: prev.book,
        chapter: prev.chapter,
        translation: current.requestedTranslation,
      },
      { notifyReaderSync: true }
    );
  }, [loadAndPlayTrack]);

  const togglePlayPause = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || !trackRef.current) return;
    setError(null);
    if (audio.paused) {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
        setError("Tap play again to resume audio.");
      }
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  }, []);

  const seekTo = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(seconds)) return;
    const clamped = Math.max(
      0,
      Math.min(audio.duration || seconds, seconds)
    );
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  }, []);

  const skipBy = useCallback((deltaSeconds: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const maxTime = Number.isFinite(audio.duration) ? audio.duration : 0;
    const nextTime = Math.max(
      0,
      Math.min(maxTime || audio.currentTime + deltaSeconds, audio.currentTime + deltaSeconds)
    );
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);
  }, []);

  const cyclePlaybackRate = useCallback(() => {
    setPlaybackRate((prev) => {
      const next = getNextPlaybackRate(prev);
      safeSetStorageItem(AUDIO_RATE_STORAGE_KEY, String(next));
      return next;
    });
  }, []);

  const setNarrator = useCallback(
    (narratorKey: string) => {
      setPreferredNarrator(narratorKey);
      safeSetStorageItem(AUDIO_NARRATOR_STORAGE_KEY, narratorKey);
      const current = trackRef.current;
      if (!current) return;
      const match = current.availableNarrators.find(
        (n) => n.key === narratorKey
      );
      if (!match || match.key === current.narratorKey) return;

      const audio = ensureAudioElement();
      if (!audio) return;

      const reqId = ++requestIdRef.current;
      const resumePlaying = !audio.paused;
      const updatedTrack: ActiveAudioTrack = {
        ...current,
        narratorKey: match.key,
        narratorLabel: match.label,
        url: match.url,
      };
      setTrack(updatedTrack);
      trackRef.current = updatedTrack;
      setCurrentTime(0);
      setDuration(0);
      setIsLoading(true);
      audio.src = match.url;
      audio.playbackRate = playbackRateRef.current;
      audio.load();
      if (resumePlaying) {
        audio
          .play()
          .then(() => {
            if (reqId === requestIdRef.current) {
              setIsPlaying(true);
              setIsLoading(false);
            }
          })
          .catch(() => {
            if (reqId === requestIdRef.current) {
              setIsPlaying(false);
              setIsLoading(false);
            }
          });
      } else {
        setIsLoading(false);
      }
    },
    [ensureAudioElement]
  );

  const toggleAutoAdvance = useCallback(() => {
    setAutoAdvance((prev) => {
      const next = !prev;
      safeSetStorageItem(AUDIO_AUTO_ADVANCE_STORAGE_KEY, String(next));
      return next;
    });
  }, []);

  const closePlayer = useCallback(() => {
    requestIdRef.current += 1;
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    setTrack(null);
    trackRef.current = null;
    setIsPlaying(false);
    setIsLoading(false);
    setError(null);
    setCurrentTime(0);
    setDuration(0);
  }, []);

  // Wire native <audio> events once an audio element exists
  useEffect(() => {
    const audio = ensureAudioElement();
    if (!audio) return;

    const onTimeUpdate = () => setCurrentTime(audio.currentTime || 0);
    const onLoadedMetadata = () => {
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
      setIsLoading(false);
    };
    const onWaiting = () => setIsLoading(true);
    const onCanPlay = () => setIsLoading(false);
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onError = () => {
      setIsPlaying(false);
      setIsLoading(false);
      if (trackRef.current) {
        setError("Could not stream chapter audio. Check your connection.");
      }
    };
    const onEnded = () => {
      setIsPlaying(false);
      if (autoAdvanceRef.current) {
        void playNextChapter();
      }
    };

    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("waiting", onWaiting);
    audio.addEventListener("canplay", onCanPlay);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("error", onError);
    audio.addEventListener("ended", onEnded);

    return () => {
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("waiting", onWaiting);
      audio.removeEventListener("canplay", onCanPlay);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("error", onError);
      audio.removeEventListener("ended", onEnded);
    };
  }, [ensureAudioElement, playNextChapter]);

  // Sync OS lock-screen / Bluetooth controls via Media Session API
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) {
      return;
    }

    const actions: MediaSessionAction[] = [
      "play",
      "pause",
      "previoustrack",
      "nexttrack",
      "seekbackward",
      "seekforward",
      "seekto",
    ];

    if (!track) {
      try {
        navigator.mediaSession.metadata = null;
        navigator.mediaSession.playbackState = "none";
        for (const action of actions) {
          navigator.mediaSession.setActionHandler(action, null);
        }
      } catch {
        // Ignore Media Session cleanup errors on unsupported browsers
      }
      return;
    }

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: `${track.book} ${track.chapter}`,
        artist: `${track.narratorLabel} · ${track.audioTranslationId}`,
        album: "Selah Audio Bible",
        artwork: [
          {
            src: "/icons/icon-192x192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "/icons/icon-512x512.png",
            sizes: "512x512",
            type: "image/png",
          },
        ],
      });
      navigator.mediaSession.playbackState = isPlaying ? "playing" : "paused";

      navigator.mediaSession.setActionHandler("play", () => {
        void togglePlayPause();
      });
      navigator.mediaSession.setActionHandler("pause", () => {
        void togglePlayPause();
      });
      navigator.mediaSession.setActionHandler("previoustrack", () => {
        void playPrevChapter();
      });
      navigator.mediaSession.setActionHandler("nexttrack", () => {
        void playNextChapter();
      });
      navigator.mediaSession.setActionHandler("seekbackward", () => {
        skipBy(-15);
      });
      navigator.mediaSession.setActionHandler("seekforward", () => {
        skipBy(15);
      });
      navigator.mediaSession.setActionHandler("seekto", (details) => {
        if (typeof details.seekTime === "number") {
          seekTo(details.seekTime);
        }
      });
    } catch {
      // Ignore Media Session errors on unsupported browsers
    }
  }, [
    track,
    isPlaying,
    togglePlayPause,
    playPrevChapter,
    playNextChapter,
    skipBy,
    seekTo,
  ]);

  return (
    <AudioBibleContext.Provider
      value={{
        track,
        isPlaying,
        isLoading,
        error,
        currentTime,
        duration,
        playbackRate,
        autoAdvance,
        miniPlayerSuppressed,
        setMiniPlayerSuppressed,
        playChapter,
        togglePlayPause,
        seekTo,
        skipBy,
        cyclePlaybackRate,
        setNarrator,
        toggleAutoAdvance,
        playNextChapter,
        playPrevChapter,
        closePlayer,
      }}
    >
      {children}
      <AudioBibleMiniPlayer />
    </AudioBibleContext.Provider>
  );
}
