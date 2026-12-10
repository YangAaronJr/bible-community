"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Ban,
  Bookmark,
  Check,
  Copy,
  MessageSquarePlus,
  Share2,
  X,
} from "lucide-react";
import type { BibleVerse } from "@/lib/bible/bible-api";
import {
  HIGHLIGHT_COLORS,
  formatVerseCopyText,
  formatVerseSelectionRef,
} from "@/lib/bible/verse-actions";
import type { HighlightColor } from "@/lib/types/database";

interface VerseActionTrayProps {
  book: string;
  chapter: number;
  translationId: string;
  selectedVerses: BibleVerse[];
  isSignedIn: boolean;
  activeHighlightColor: HighlightColor | null;
  hasAnyHighlight: boolean;
  isBookmarked: boolean;
  savingHighlight: boolean;
  savingBookmark: boolean;
  onHighlight: (color: HighlightColor | null) => void;
  onToggleBookmark: () => void;
  onOpenReflect: () => void;
  onClearSelection: () => void;
}

export default function VerseActionTray({
  book,
  chapter,
  translationId,
  selectedVerses,
  isSignedIn,
  activeHighlightColor,
  hasAnyHighlight,
  isBookmarked,
  savingHighlight,
  savingBookmark,
  onHighlight,
  onToggleBookmark,
  onOpenReflect,
  onClearSelection,
}: VerseActionTrayProps) {
  const [copied, setCopied] = useState(false);
  const [sharedFeedback, setSharedFeedback] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState(false);

  if (selectedVerses.length === 0) return null;

  const verseNumbers = selectedVerses.map((v) => v.verse);
  const refLabel = formatVerseSelectionRef(book, chapter, verseNumbers);
  const formattedText = formatVerseCopyText(
    book,
    chapter,
    selectedVerses,
    translationId
  );

  async function copyToClipboard(text: string): Promise<boolean> {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fall through to execCommand fallback
    }
    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  }

  async function handleCopy() {
    const ok = await copyToClipboard(formattedText);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  }

  async function handleShare() {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: refLabel,
          text: formattedText,
        });
        return;
      } catch (err) {
        // Ignore user cancel; fallback to copy for other errors
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }
      }
    }
    const ok = await copyToClipboard(formattedText);
    if (ok) {
      setSharedFeedback("Copied to share");
      setTimeout(() => setSharedFeedback(null), 1800);
    }
  }

  function handleHighlightClick(color: HighlightColor | null) {
    if (!isSignedIn) {
      setAuthNotice(true);
      return;
    }
    setAuthNotice(false);
    // Tapping the already-active color removes the highlight
    if (color && activeHighlightColor === color) {
      onHighlight(null);
      return;
    }
    onHighlight(color);
  }

  function handleBookmarkClick() {
    if (!isSignedIn) {
      setAuthNotice(true);
      return;
    }
    setAuthNotice(false);
    onToggleBookmark();
  }

  return (
    <div
      role="region"
      aria-label={`Verse actions for ${refLabel}`}
      className="fixed bottom-16 sm:bottom-5 inset-x-0 z-30 px-3 sm:px-4 flex justify-center pointer-events-none"
    >
      <div className="pointer-events-auto w-full max-w-md rounded-2xl bg-[#FAF9F6]/98 dark:bg-[#1E1E1C]/98 backdrop-blur-md border border-[#E6E1D6] dark:border-[#2E2E2B] shadow-xl p-3.5 space-y-3">
        {/* Header: Selected reference + Clear */}
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="font-serif text-sm font-medium text-[#1F2937] dark:text-[#F3F2EE] truncate">
              {refLabel}
            </p>
            <p className="text-[10.5px] text-[#6B7280] dark:text-[#A3A19A]">
              Tap more verses to expand selection
            </p>
          </div>
          <button
            type="button"
            onClick={onClearSelection}
            aria-label="Clear verse selection"
            className="w-7 h-7 rounded-full flex items-center justify-center text-[#6B7280] hover:text-[#1F2937] hover:bg-[#F4F1EA] dark:text-[#A3A19A] dark:hover:text-[#F3F2EE] dark:hover:bg-[#252522] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Highlight Color Circles */}
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2.5">
            {HIGHLIGHT_COLORS.map((spec) => {
              const isActive = activeHighlightColor === spec.id;
              return (
                <button
                  key={spec.id}
                  type="button"
                  disabled={savingHighlight}
                  onClick={() => handleHighlightClick(spec.id)}
                  title={`Highlight ${spec.label}`}
                  aria-label={`Highlight ${spec.label}`}
                  aria-pressed={isActive}
                  className={`w-7 h-7 rounded-full border-2 flex items-center justify-center transition-transform hover:scale-110 active:scale-95 cursor-pointer disabled:opacity-50 ${
                    spec.swatchClass
                  } ${
                    isActive
                      ? "ring-2 ring-offset-2 ring-[#4A6B5D] dark:ring-[#7C9A82] dark:ring-offset-[#1E1E1C] scale-105"
                      : ""
                  }`}
                >
                  {isActive && (
                    <Check className="w-3.5 h-3.5 text-[#1F2937] dark:text-[#F3F2EE]" />
                  )}
                </button>
              );
            })}

            {hasAnyHighlight && (
              <button
                type="button"
                disabled={savingHighlight}
                onClick={() => handleHighlightClick(null)}
                title="Remove highlight"
                aria-label="Remove highlight"
                className="w-7 h-7 rounded-full border border-[#E6E1D6] dark:border-[#2E2E2B] bg-white dark:bg-[#252522] text-[#6B7280] dark:text-[#A3A19A] hover:text-[#1F2937] dark:hover:text-[#F3F2EE] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
              >
                <Ban className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {sharedFeedback && (
            <span className="text-[11px] font-medium text-[#4A6B5D] dark:text-[#7C9A82]">
              {sharedFeedback}
            </span>
          )}
        </div>

        {/* Action Buttons Row: Reflect, Bookmark, Copy, Share */}
        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={onOpenReflect}
            className="flex flex-col items-center justify-center gap-1 py-2 px-1.5 rounded-xl bg-white dark:bg-[#141413] border border-[#E6E1D6] dark:border-[#2E2E2B] hover:bg-[#F4F1EA] dark:hover:bg-[#252522] text-[#1F2937] dark:text-[#F3F2EE] transition-colors cursor-pointer"
          >
            <MessageSquarePlus className="w-4 h-4 text-[#4A6B5D] dark:text-[#7C9A82]" />
            <span className="text-[11px] font-medium">Reflect</span>
          </button>

          <button
            type="button"
            disabled={savingBookmark}
            onClick={handleBookmarkClick}
            aria-pressed={isBookmarked}
            className={`flex flex-col items-center justify-center gap-1 py-2 px-1.5 rounded-xl border transition-colors cursor-pointer disabled:opacity-60 ${
              isBookmarked
                ? "bg-[#EBF1EE] dark:bg-[#212B25] border-[#CFE0D6] dark:border-[#324439] text-[#4A6B5D] dark:text-[#7C9A82]"
                : "bg-white dark:bg-[#141413] border-[#E6E1D6] dark:border-[#2E2E2B] hover:bg-[#F4F1EA] dark:hover:bg-[#252522] text-[#1F2937] dark:text-[#F3F2EE]"
            }`}
          >
            <Bookmark
              className={`w-4 h-4 ${
                isBookmarked
                  ? "fill-current text-[#4A6B5D] dark:text-[#7C9A82]"
                  : "text-[#4A6B5D] dark:text-[#7C9A82]"
              }`}
            />
            <span className="text-[11px] font-medium">
              {isBookmarked ? "Saved" : "Bookmark"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="flex flex-col items-center justify-center gap-1 py-2 px-1.5 rounded-xl bg-white dark:bg-[#141413] border border-[#E6E1D6] dark:border-[#2E2E2B] hover:bg-[#F4F1EA] dark:hover:bg-[#252522] text-[#1F2937] dark:text-[#F3F2EE] transition-colors cursor-pointer"
          >
            {copied ? (
              <Check className="w-4 h-4 text-[#4A6B5D] dark:text-[#7C9A82]" />
            ) : (
              <Copy className="w-4 h-4 text-[#4A6B5D] dark:text-[#7C9A82]" />
            )}
            <span className="text-[11px] font-medium">
              {copied ? "Copied" : "Copy"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="flex flex-col items-center justify-center gap-1 py-2 px-1.5 rounded-xl bg-white dark:bg-[#141413] border border-[#E6E1D6] dark:border-[#2E2E2B] hover:bg-[#F4F1EA] dark:hover:bg-[#252522] text-[#1F2937] dark:text-[#F3F2EE] transition-colors cursor-pointer"
          >
            <Share2 className="w-4 h-4 text-[#4A6B5D] dark:text-[#7C9A82]" />
            <span className="text-[11px] font-medium">Share</span>
          </button>
        </div>

        {authNotice && !isSignedIn && (
          <p className="text-[11px] text-center text-[#6B7280] dark:text-[#A3A19A]">
            <Link
              href="/login"
              className="font-semibold text-[#4A6B5D] dark:text-[#7C9A82] underline"
            >
              Sign in
            </Link>{" "}
            to save highlights and bookmarks across devices.
          </p>
        )}
      </div>
    </div>
  );
}
