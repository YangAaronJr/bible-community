"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Headphones,
  Loader2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  X,
} from "lucide-react";
import { formatAudioTime } from "@/lib/bible/audio-bible";
import { useAudioBible } from "./AudioBibleProvider";

const HIDDEN_AUDIO_ROUTES = ["/login", "/reset-password", "/onboarding"];

export default function AudioBibleMiniPlayer() {
  const pathname = usePathname();
  const {
    track,
    isPlaying,
    isLoading,
    error,
    currentTime,
    duration,
    playbackRate,
    autoAdvance,
    miniPlayerSuppressed,
    togglePlayPause,
    seekTo,
    skipBy,
    cyclePlaybackRate,
    setNarrator,
    toggleAutoAdvance,
    playNextChapter,
    playPrevChapter,
    closePlayer,
  } = useAudioBible();

  const isHiddenRoute = Boolean(
    pathname &&
      HIDDEN_AUDIO_ROUTES.some(
        (route) => pathname === route || pathname.startsWith(`${route}/`)
      )
  );

  useEffect(() => {
    if (isHiddenRoute && (track || error)) {
      closePlayer();
    }
  }, [isHiddenRoute, track, error, closePlayer]);

  if (isHiddenRoute || miniPlayerSuppressed || (!track && !error)) return null;

  const isOnReader = pathname === "/reader";
  const readerHref = track
    ? `/reader?book=${encodeURIComponent(track.book)}&chapter=${track.chapter}`
    : "/reader";

  const cycleNarrator = () => {
    if (!track || track.availableNarrators.length <= 1) return;
    const idx = track.availableNarrators.findIndex(
      (n) => n.key === track.narratorKey
    );
    const next =
      track.availableNarrators[(idx + 1) % track.availableNarrators.length];
    if (next) setNarrator(next.key);
  };

  return (
    <div
      role="region"
      aria-label="Audio Bible Player"
      className="fixed bottom-[5.75rem] inset-x-0 z-[25] px-3 sm:px-4 pb-[env(safe-area-inset-bottom)] pointer-events-none flex justify-center"
    >
      <div className="pointer-events-auto w-full max-w-md bg-[#FAF9F6]/95 backdrop-blur-md border border-[#E6E1D6] rounded-2xl shadow-lg px-3.5 py-2.5 space-y-2">
        {/* Top Row: Reference, Narrator, Speed, Auto-Advance & Close */}
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex items-center gap-2">
            <span className="w-7 h-7 rounded-full bg-[#EBF1EE] text-[#4A6B5D] flex items-center justify-center shrink-0">
              <Headphones className="w-3.5 h-3.5" />
            </span>
            <div className="min-w-0">
              {track ? (
                <>
                  {isOnReader ? (
                    <div className="text-xs font-semibold text-[#1F2937] truncate">
                      {track.book} {track.chapter}
                    </div>
                  ) : (
                    <Link
                      href={readerHref}
                      className="block text-xs font-semibold text-[#1F2937] hover:text-[#4A6B5D] truncate transition-colors"
                    >
                      {track.book} {track.chapter}
                    </Link>
                  )}
                  <div className="flex items-center gap-1.5 text-[10.5px] text-[#6B7280] truncate">
                    <span>{track.audioTranslationId} Audio</span>
                    <span>·</span>
                    {track.availableNarrators.length > 1 ? (
                      <button
                        type="button"
                        onClick={cycleNarrator}
                        title="Switch narrator"
                        className="hover:text-[#4A6B5D] underline decoration-dotted underline-offset-2 cursor-pointer truncate"
                      >
                        {track.narratorLabel}
                      </button>
                    ) : (
                      <span className="truncate">{track.narratorLabel}</span>
                    )}
                  </div>
                </>
              ) : (
                <div className="text-xs font-medium text-[#1F2937]">
                  Audio Bible
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={cyclePlaybackRate}
              aria-label={`Playback speed ${playbackRate}x`}
              title="Change playback speed"
              className="px-2 py-1 rounded-full bg-[#F4F1EA] hover:bg-[#EAE5DA] text-[10.5px] font-semibold text-[#4A6B5D] transition-colors cursor-pointer"
            >
              {playbackRate}x
            </button>
            <button
              type="button"
              onClick={toggleAutoAdvance}
              aria-label={
                autoAdvance
                  ? "Auto-advance to next chapter enabled"
                  : "Auto-advance to next chapter disabled"
              }
              aria-pressed={autoAdvance}
              title={
                autoAdvance
                  ? "Auto-advance chapters: On"
                  : "Auto-advance chapters: Off"
              }
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                autoAdvance
                  ? "bg-[#EBF1EE] text-[#4A6B5D]"
                  : "bg-[#F4F1EA] text-[#6B7280] hover:text-[#1F2937]"
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={closePlayer}
              aria-label="Close audio player"
              className="w-7 h-7 rounded-full hover:bg-[#F4F1EA] text-[#6B7280] hover:text-[#1F2937] flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {error ? (
          <p className="text-[11px] text-[#9B3A3A] px-1">{error}</p>
        ) : (
          <>
            {/* Scrub Bar + Timestamps */}
            <div className="flex items-center gap-2">
              <span className="text-[10px] tabular-nums text-[#6B7280] w-8 text-right shrink-0">
                {formatAudioTime(currentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={duration || 100}
                step={1}
                value={Math.min(currentTime, duration || 100)}
                onChange={(e) => seekTo(Number(e.target.value))}
                aria-label="Seek audio position"
                disabled={!duration}
                className="flex-1 h-1.5 accent-[#4A6B5D] cursor-pointer disabled:opacity-40"
              />
              <span className="text-[10px] tabular-nums text-[#6B7280] w-8 shrink-0">
                {formatAudioTime(duration)}
              </span>
            </div>

            {/* Transport Controls */}
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => void playPrevChapter()}
                aria-label="Previous chapter"
                title="Previous chapter"
                className="w-8 h-8 rounded-full hover:bg-[#F4F1EA] text-[#1F2937] flex items-center justify-center transition-colors cursor-pointer"
              >
                <SkipBack className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => skipBy(-15)}
                aria-label="Rewind 15 seconds"
                title="Back 15s"
                className="w-8 h-8 rounded-full hover:bg-[#F4F1EA] text-[#6B7280] hover:text-[#1F2937] flex items-center justify-center transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => void togglePlayPause()}
                aria-label={isPlaying ? "Pause audio" : "Play audio"}
                className="w-10 h-10 rounded-full bg-[#4A6B5D] hover:bg-[#3D5A4E] text-white flex items-center justify-center shadow-xs transition-colors cursor-pointer"
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => skipBy(15)}
                aria-label="Forward 15 seconds"
                title="Forward 15s"
                className="w-8 h-8 rounded-full hover:bg-[#F4F1EA] text-[#6B7280] hover:text-[#1F2937] flex items-center justify-center transition-colors cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => void playNextChapter()}
                aria-label="Next chapter"
                title="Next chapter"
                className="w-8 h-8 rounded-full hover:bg-[#F4F1EA] text-[#1F2937] flex items-center justify-center transition-colors cursor-pointer"
              >
                <SkipForward className="w-4 h-4" />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
