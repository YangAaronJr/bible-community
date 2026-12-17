import { BIBLE_BOOKS } from "@/lib/plans/reading-plans";

export const AUDIO_PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 2] as const;
export type AudioPlaybackRate = (typeof AUDIO_PLAYBACK_RATES)[number];

export const AUDIO_RATE_STORAGE_KEY = "selah_audio_playback_rate";
export const AUDIO_NARRATOR_STORAGE_KEY = "selah_audio_narrator";
export const AUDIO_AUTO_ADVANCE_STORAGE_KEY = "selah_audio_auto_advance";

const PREFERRED_NARRATOR_ORDER = ["hays", "souer", "david"] as const;

const NARRATOR_DISPLAY_NAMES: Record<string, string> = {
  hays: "Barry Hays",
  souer: "Bob Souer",
  david: "David",
  wordproject: "WordProject",
};

export interface ResolvedAudioTrack {
  narratorKey: string;
  narratorLabel: string;
  url: string;
  availableNarrators: Array<{ key: string; label: string; url: string }>;
}

export function getNarratorDisplayName(key: string): string {
  const normalized = key.trim().toLowerCase();
  if (NARRATOR_DISPLAY_NAMES[normalized]) {
    return NARRATOR_DISPLAY_NAMES[normalized];
  }
  if (!normalized) return "Narrator";
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

export function selectPreferredAudioTrack(
  audioLinks: Record<string, string> | undefined | null,
  preferredNarrator?: string | null
): ResolvedAudioTrack | null {
  if (!audioLinks) return null;
  const entries = Object.entries(audioLinks).filter(
    ([, url]) =>
      typeof url === "string" &&
      (url.startsWith("https://") || url.startsWith("http://"))
  );
  if (entries.length === 0) return null;

  const availableNarrators = entries
    .map(([key, url]) => ({
      key,
      label: getNarratorDisplayName(key),
      url,
    }))
    .sort((a, b) => {
      const idxA = PREFERRED_NARRATOR_ORDER.indexOf(
        a.key.toLowerCase() as (typeof PREFERRED_NARRATOR_ORDER)[number]
      );
      const idxB = PREFERRED_NARRATOR_ORDER.indexOf(
        b.key.toLowerCase() as (typeof PREFERRED_NARRATOR_ORDER)[number]
      );
      const rankA = idxA === -1 ? 99 : idxA;
      const rankB = idxB === -1 ? 99 : idxB;
      return rankA - rankB || a.label.localeCompare(b.label);
    });

  const preferredMatch = preferredNarrator
    ? availableNarrators.find(
        (n) => n.key.toLowerCase() === preferredNarrator.toLowerCase()
      )
    : undefined;

  const chosen = preferredMatch || availableNarrators[0];
  return {
    narratorKey: chosen.key,
    narratorLabel: chosen.label,
    url: chosen.url,
    availableNarrators,
  };
}

export function getAdjacentChapter(
  book: string,
  chapter: number,
  direction: "prev" | "next"
): { book: string; chapter: number } | null {
  const bookIndex = BIBLE_BOOKS.findIndex((b) => b.name === book);
  if (bookIndex < 0) return null;
  const currentBook = BIBLE_BOOKS[bookIndex];

  if (direction === "next") {
    if (chapter < currentBook.chapters) {
      return { book: currentBook.name, chapter: chapter + 1 };
    }
    if (bookIndex + 1 < BIBLE_BOOKS.length) {
      return { book: BIBLE_BOOKS[bookIndex + 1].name, chapter: 1 };
    }
    return null;
  }

  if (chapter > 1) {
    return { book: currentBook.name, chapter: chapter - 1 };
  }
  if (bookIndex > 0) {
    const prevBook = BIBLE_BOOKS[bookIndex - 1];
    return { book: prevBook.name, chapter: prevBook.chapters };
  }
  return null;
}

export function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return "0:00";
  }
  const totalSeconds = Math.floor(seconds);
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const paddedSecs = secs.toString().padStart(2, "0");

  if (hours > 0) {
    return `${hours}:${mins.toString().padStart(2, "0")}:${paddedSecs}`;
  }
  return `${mins}:${paddedSecs}`;
}

export function isValidPlaybackRate(value: number): value is AudioPlaybackRate {
  return (AUDIO_PLAYBACK_RATES as readonly number[]).includes(value);
}

export function getNextPlaybackRate(
  current: AudioPlaybackRate
): AudioPlaybackRate {
  const idx = AUDIO_PLAYBACK_RATES.indexOf(current);
  if (idx < 0) return 1;
  return AUDIO_PLAYBACK_RATES[(idx + 1) % AUDIO_PLAYBACK_RATES.length];
}
