"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Bookmark, Trash2, X } from "lucide-react";
import { formatNoteDate, formatVerseRef } from "@/lib/journey/notes-filter";

export interface SavedBookmarkRow {
  id: string;
  book: string;
  chapter: number;
  verse_start: number;
  verse_end: number;
  created_at: string;
}

interface ReaderBookmarksSheetProps {
  open: boolean;
  isSignedIn: boolean;
  bookmarks: SavedBookmarkRow[];
  onSelectBookmark: (bookmark: SavedBookmarkRow) => void;
  onDeleteBookmark: (bookmarkId: string) => void;
  onClose: () => void;
}

export default function ReaderBookmarksSheet({
  open,
  isSignedIn,
  bookmarks,
  onSelectBookmark,
  onDeleteBookmark,
  onClose,
}: ReaderBookmarksSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Saved verse bookmarks"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-[#FAF9F6] dark:bg-[#1E1E1C] border border-[#E6E1D6] dark:border-[#2E2E2B] shadow-xl overflow-hidden max-h-[80vh] flex flex-col"
      >
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#E6E1D6] dark:border-[#2E2E2B] bg-white dark:bg-[#1E1E1C]">
          <div className="flex items-center gap-2">
            <Bookmark className="w-4 h-4 text-[#4A6B5D] dark:text-[#7C9A82]" />
            <h2 className="font-serif text-lg font-medium text-[#1F2937] dark:text-[#F3F2EE]">
              Bookmarks
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bookmarks"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#6B7280] hover:text-[#1F2937] hover:bg-[#F4F1EA] dark:text-[#A3A19A] dark:hover:text-[#F3F2EE] dark:hover:bg-[#252522] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {!isSignedIn ? (
            <div className="rounded-xl bg-white dark:bg-[#141413] border border-[#E6E1D6] dark:border-[#2E2E2B] p-6 text-center space-y-2">
              <p className="text-xs text-[#6B7280] dark:text-[#A3A19A]">
                Sign in to save and sync your verse bookmarks.
              </p>
              <Link
                href="/login"
                onClick={onClose}
                className="inline-flex items-center justify-center px-4 py-1.5 rounded-full text-xs font-medium bg-[#4A6B5D] dark:bg-[#7C9A82] text-white dark:text-[#141413]"
              >
                Sign In
              </Link>
            </div>
          ) : bookmarks.length === 0 ? (
            <div className="rounded-xl bg-white dark:bg-[#141413] border border-[#E6E1D6] dark:border-[#2E2E2B] p-6 text-center space-y-1">
              <p className="font-serif text-sm text-[#1F2937] dark:text-[#F3F2EE]">
                No bookmarks yet
              </p>
              <p className="text-xs text-[#6B7280] dark:text-[#A3A19A]">
                Tap any verse while reading and press Bookmark to save it here.
              </p>
            </div>
          ) : (
            bookmarks.map((bm) => (
              <div
                key={bm.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-white dark:bg-[#141413] border border-[#E6E1D6] dark:border-[#2E2E2B] px-3.5 py-2.5"
              >
                <button
                  type="button"
                  onClick={() => onSelectBookmark(bm)}
                  className="flex-1 text-left min-w-0 cursor-pointer group"
                >
                  <p className="font-serif text-sm font-medium text-[#1F2937] dark:text-[#F3F2EE] group-hover:text-[#4A6B5D] dark:group-hover:text-[#7C9A82] transition-colors truncate">
                    {bm.book} {bm.chapter} ·{" "}
                    {formatVerseRef(bm.verse_start, bm.verse_end)}
                  </p>
                  <p className="text-[11px] text-[#6B7280] dark:text-[#A3A19A]">
                    Saved {formatNoteDate(bm.created_at)}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteBookmark(bm.id)}
                  aria-label={`Remove bookmark ${bm.book} ${bm.chapter}:${bm.verse_start}`}
                  className="p-1.5 rounded-lg text-[#6B7280] hover:text-red-600 dark:text-[#A3A19A] dark:hover:text-red-400 transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="px-5 py-3 border-t border-[#E6E1D6] dark:border-[#2E2E2B] bg-[#F4F1EA]/60 dark:bg-[#141413]/50 flex items-center justify-between">
          <Link
            href="/journey?tab=saved"
            onClick={onClose}
            className="text-xs font-medium text-[#4A6B5D] dark:text-[#7C9A82] hover:underline"
          >
            View all in Journey →
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-white dark:bg-[#252522] border border-[#E6E1D6] dark:border-[#2E2E2B] text-[#1F2937] dark:text-[#F3F2EE] hover:bg-[#F4F1EA] dark:hover:bg-[#2E2E2B] transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
