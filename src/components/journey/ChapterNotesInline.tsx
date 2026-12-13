"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  BookOpenText,
  CheckCircle2,
  ChevronDown,
  Loader2,
  X,
} from "lucide-react";
import {
  DEFAULT_TRANSLATION,
  TRANSLATION_STORAGE_KEY,
  fetchChapter,
  isValidTranslation,
  type BibleChapterResponse,
} from "@/lib/bible/bible-api";
import { safeGetStorageItem } from "@/lib/storage/safe-storage";
import {
  formatNoteDate,
  formatVerseRef,
  type JourneyNoteItem,
} from "@/lib/journey/notes-filter";

export type PrivateVerseNote = JourneyNoteItem;

export function ChapterNoteIndexCard({
  notes,
  onOpen,
}: {
  notes: PrivateVerseNote[];
  onOpen: () => void;
}) {
  if (notes.length === 0) return null;

  const first = notes[0];

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
      aria-label={`Read ${notes.length} ${
        notes.length === 1 ? "reflection" : "reflections"
      }`}
      className="w-[104px] sm:w-[122px] text-left rounded-lg bg-white dark:bg-[#1E1E1C] border border-[#E6E1D6] dark:border-[#2E2E2B] border-t-2 border-t-[#6C8879] dark:border-t-[#7C9A82] px-2 py-1.5 shadow-2xs hover:border-[#4A6B5D]/60 dark:hover:border-[#7C9A82]/60 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4A6B5D]/40"
    >
      <div className="flex items-center justify-between gap-1 mb-0.5">
        <span className="text-[10px] font-medium text-[#4A6B5D] dark:text-[#7C9A82] truncate">
          {formatVerseRef(first.verse_start, first.verse_end)}
        </span>
        {notes.length > 1 && (
          <span className="text-[9px] text-[#6B7280] dark:text-[#A3A19A] shrink-0">
            +{notes.length - 1}
          </span>
        )}
      </div>
      <p className="text-[10px] leading-snug text-[#4B5563] dark:text-[#D1CFC7] line-clamp-2 break-words">
        {first.content}
      </p>
    </button>
  );
}

export function ChapterNotesModal({
  bookName,
  chapter,
  notes,
  isRead,
  inPlan = true,
  savingRead = false,
  onToggleRead,
  onClose,
}: {
  bookName: string;
  chapter: number;
  notes: PrivateVerseNote[];
  isRead: boolean;
  inPlan?: boolean;
  savingRead?: boolean;
  onToggleRead: () => void;
  onClose: () => void;
}) {
  const [expandedNoteIds, setExpandedNoteIds] = useState<Set<string>>(
    () => new Set()
  );
  const [chapterData, setChapterData] = useState<BibleChapterResponse | null>(
    null
  );
  const [verseError, setVerseError] = useState<string | null>(null);
  const verseLoading = notes.length > 0 && !chapterData && !verseError;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (notes.length === 0) return;
    let cancelled = false;

    const saved = safeGetStorageItem(TRANSLATION_STORAGE_KEY);
    const translation = isValidTranslation(saved) ? saved : DEFAULT_TRANSLATION;

    fetchChapter(bookName, chapter, translation)
      .then((data) => {
        if (!cancelled) {
          setChapterData(data);
          setVerseError(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setVerseError("Could not load verse text.");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [bookName, chapter, notes.length]);

  const toggleNoteVerse = (noteId: string) => {
    setExpandedNoteIds((prev) => {
      const next = new Set(prev);
      if (next.has(noteId)) {
        next.delete(noteId);
      } else {
        next.add(noteId);
      }
      return next;
    });
  };

  const readerHref = `/reader?book=${encodeURIComponent(
    bookName
  )}&chapter=${chapter}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${bookName} ${chapter} details and reflections`}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-[#FAF9F6] dark:bg-[#1E1E1C] border border-[#E6E1D6] dark:border-[#2E2E2B] shadow-lg overflow-hidden"
      >
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#E6E1D6] dark:border-[#2E2E2B]">
          <div>
            <h2 className="font-serif text-lg font-medium text-[#1F2937] dark:text-[#F3F2EE]">
              {bookName} {chapter}
            </h2>
            <p className="text-[11px] text-[#6B7280] dark:text-[#A3A19A]">
              {notes.length > 0
                ? `${notes.length} ${
                    notes.length === 1 ? "reflection" : "reflections"
                  }`
                : "Chapter progress & reflections"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chapter modal"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#6B7280] hover:text-[#1F2937] hover:bg-[#F4F1EA] dark:text-[#A3A19A] dark:hover:text-[#F3F2EE] dark:hover:bg-[#252522] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Plan-Specific Mark Chapter Read Pill */}
        {inPlan && (
          <div className="px-5 py-3 border-b border-[#E6E1D6]/70 dark:border-[#2E2E2B]/70 bg-[#F4F1EA]/40 dark:bg-[#141413]/40 flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={savingRead}
              onClick={onToggleRead}
              aria-pressed={isRead}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium transition-colors cursor-pointer disabled:opacity-60 ${
                isRead
                  ? "bg-[#4A6B5D] dark:bg-[#7C9A82] text-white dark:text-[#141413]"
                  : "bg-white dark:bg-[#252522] border border-[#E6E1D6] dark:border-[#2E2E2B] hover:bg-[#F4F1EA] dark:hover:bg-[#2E2E2B] text-[#1F2937] dark:text-[#F3F2EE]"
              }`}
            >
              {savingRead ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              <span>{isRead ? "Read in Plan" : "Mark Read in Plan"}</span>
            </button>

            <span className="text-[11px] text-[#6B7280] dark:text-[#A3A19A]">
              {isRead ? "Tap to unmark in plan" : "Track in current plan"}
            </span>
          </div>
        )}

        <div className="max-h-[55vh] overflow-y-auto px-5 py-4 space-y-3">
          {notes.length === 0 ? (
            <div className="rounded-xl bg-white dark:bg-[#141413] border border-[#E6E1D6] dark:border-[#2E2E2B] px-4 py-6 text-center space-y-1">
              <p className="font-serif text-sm text-[#1F2937] dark:text-[#F3F2EE]">
                No reflections for this chapter yet
              </p>
              <p className="text-xs text-[#6B7280] dark:text-[#A3A19A]">
                Tap any verse in the Reader to jot down a note.
              </p>
            </div>
          ) : (
            notes.map((note) => {
              const dateLabel = formatNoteDate(note.created_at);
              const isExpanded = expandedNoteIds.has(note.id);
              const attachedVerses = chapterData
                ? chapterData.verses.filter(
                    (v) =>
                      v.verse >= note.verse_start && v.verse <= note.verse_end
                  )
                : [];

              return (
                <article
                  key={note.id}
                  className="rounded-xl bg-white dark:bg-[#141413] border border-[#E6E1D6] dark:border-[#2E2E2B] px-3.5 py-3"
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <button
                      type="button"
                      onClick={() => toggleNoteVerse(note.id)}
                      aria-expanded={isExpanded}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4A6B5D] dark:text-[#7C9A82] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4A6B5D]/40 rounded"
                    >
                      <BookOpenText className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {formatVerseRef(note.verse_start, note.verse_end)}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-150 ${
                          isExpanded ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {dateLabel && (
                      <span className="text-[11px] text-[#6B7280] dark:text-[#A3A19A]">
                        {dateLabel}
                      </span>
                    )}
                  </div>

                  {isExpanded && (
                    <div className="mb-2.5 rounded-lg bg-[#FAF9F6] dark:bg-[#1E1E1C] border border-[#E6E1D6] dark:border-[#2E2E2B] px-3 py-2 text-xs leading-relaxed text-[#374151] dark:text-[#D1CFC7]">
                      {verseLoading ? (
                        <span className="inline-flex items-center gap-1.5 text-[#6B7280] dark:text-[#A3A19A]">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          Loading verse...
                        </span>
                      ) : verseError ? (
                        <span className="text-[#6B7280] dark:text-[#A3A19A]">
                          {verseError}
                        </span>
                      ) : attachedVerses.length > 0 ? (
                        <div className="space-y-1">
                          {attachedVerses.map((v) => (
                            <p key={v.verse} className="font-serif text-[13px]">
                              <span className="font-sans text-[10px] font-semibold text-[#4A6B5D] dark:text-[#7C9A82] mr-1 align-top">
                                {v.verse}
                              </span>
                              {v.text}
                            </p>
                          ))}
                          {chapterData?.translation_id && (
                            <p className="text-[10px] text-[#6B7280] dark:text-[#A3A19A] text-right pt-0.5">
                              {chapterData.translation_id}
                            </p>
                          )}
                        </div>
                      ) : (
                        <span className="text-[#6B7280] dark:text-[#A3A19A]">
                          Verse text unavailable.
                        </span>
                      )}
                    </div>
                  )}

                  <p className="text-sm leading-relaxed text-[#1F2937] dark:text-[#F3F2EE] whitespace-pre-line break-words">
                    {note.content}
                  </p>
                </article>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between gap-3 px-5 py-3 border-t border-[#E6E1D6] dark:border-[#2E2E2B] bg-[#F4F1EA]/60 dark:bg-[#141413]/50">
          <Link
            href={readerHref}
            className="text-xs font-medium text-[#4A6B5D] dark:text-[#7C9A82] hover:underline"
          >
            Open in Reader →
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-white dark:bg-[#252522] border border-[#E6E1D6] dark:border-[#2E2E2B] text-[#1F2937] dark:text-[#F3F2EE] hover:bg-[#F4F1EA] dark:hover:bg-[#2E2E2B] transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
