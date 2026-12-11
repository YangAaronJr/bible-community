"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BookOpenText, ChevronDown, Loader2, Search, X } from "lucide-react";
import {
  DEFAULT_TRANSLATION,
  TRANSLATION_STORAGE_KEY,
  fetchChapter,
  isValidTranslation,
  type BibleChapterResponse,
} from "@/lib/bible/bible-api";
import { safeGetStorageItem } from "@/lib/storage/safe-storage";
import {
  filterAndSortNotes,
  formatNoteDate,
  formatVerseRef,
  getAvailableNoteBooks,
  type JourneyNoteItem,
} from "@/lib/journey/notes-filter";

interface JourneyNotesViewProps {
  notes: JourneyNoteItem[];
}

export default function JourneyNotesView({ notes }: JourneyNotesViewProps) {
  const [query, setQuery] = useState("");
  const [selectedBook, setSelectedBook] = useState<string>("all");
  const [expandedNoteIds, setExpandedNoteIds] = useState<Set<string>>(
    () => new Set()
  );
  const [chapterCache, setChapterCache] = useState<
    Record<string, BibleChapterResponse>
  >({});
  const [loadingChapters, setLoadingChapters] = useState<Set<string>>(
    () => new Set()
  );
  const [chapterErrors, setChapterErrors] = useState<Record<string, string>>(
    {}
  );

  const availableBooks = useMemo(() => getAvailableNoteBooks(notes), [notes]);

  const filteredNotes = useMemo(
    () =>
      filterAndSortNotes(notes, {
        query,
        book: selectedBook,
      }),
    [notes, query, selectedBook]
  );

  const hasFilters = query.trim().length > 0 || selectedBook !== "all";

  const toggleExpandNote = (note: JourneyNoteItem) => {
    const isCurrentlyExpanded = expandedNoteIds.has(note.id);
    setExpandedNoteIds((prev) => {
      const next = new Set(prev);
      if (next.has(note.id)) {
        next.delete(note.id);
      } else {
        next.add(note.id);
      }
      return next;
    });

    if (isCurrentlyExpanded) return;

    const key = `${note.book}:${note.chapter}`;
    if (chapterCache[key] || loadingChapters.has(key)) return;

    const saved = safeGetStorageItem(TRANSLATION_STORAGE_KEY);
    const translation = isValidTranslation(saved) ? saved : DEFAULT_TRANSLATION;

    setLoadingChapters((prev) => new Set(prev).add(key));
    fetchChapter(note.book, note.chapter, translation)
      .then((data) => {
        setChapterCache((prev) => ({ ...prev, [key]: data }));
        setChapterErrors((prev) => {
          if (!prev[key]) return prev;
          const next = { ...prev };
          delete next[key];
          return next;
        });
      })
      .catch(() => {
        setChapterErrors((prev) => ({
          ...prev,
          [key]: "Could not load verse text.",
        }));
      })
      .finally(() => {
        setLoadingChapters((prev) => {
          const next = new Set(prev);
          next.delete(key);
          return next;
        });
      });
  };

  if (notes.length === 0) {
    return (
      <div className="rounded-2xl bg-white dark:bg-[#1E1E1C] border border-[#E6E1D6] dark:border-[#2E2E2B] px-6 py-10 text-center space-y-3">
        <div className="mx-auto w-10 h-10 rounded-full bg-[#EBF1EE] dark:bg-[#212B25] flex items-center justify-center text-[#4A6B5D] dark:text-[#7C9A82]">
          <BookOpenText className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h2 className="font-serif text-lg font-medium text-[#1F2937] dark:text-[#F3F2EE]">
            No reflections yet
          </h2>
          <p className="text-xs leading-relaxed text-[#6B7280] dark:text-[#A3A19A] max-w-xs mx-auto">
            Tap any verse while reading Scripture to save a private or shared
            reflection — it will appear here for easy searching.
          </p>
        </div>
        <div className="pt-1">
          <Link
            href="/reader"
            className="inline-flex items-center justify-center px-4 py-2 rounded-full text-xs font-medium bg-[#4A6B5D] dark:bg-[#7C9A82] text-white dark:text-[#141413] hover:bg-[#3D5A4E] dark:hover:bg-[#63826A] transition-colors"
          >
            Open Bible Reader
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Search & Book Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#6B7280] dark:text-[#A3A19A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search notes, books, or verses..."
            aria-label="Search verse reflections"
            className="w-full pl-9 pr-8 py-2 rounded-full text-xs bg-white dark:bg-[#1E1E1C] border border-[#E6E1D6] dark:border-[#2E2E2B] text-[#1F2937] dark:text-[#F3F2EE] placeholder-[#6B7280] dark:placeholder-[#A3A19A] focus:outline-none focus:ring-2 focus:ring-[#4A6B5D]/35 dark:focus:ring-[#7C9A82]/35"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full flex items-center justify-center text-[#6B7280] hover:text-[#1F2937] dark:text-[#A3A19A] dark:hover:text-[#F3F2EE]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <select
          value={selectedBook}
          onChange={(e) => setSelectedBook(e.target.value)}
          aria-label="Filter reflections by book"
          className="px-3.5 py-2 rounded-full text-xs bg-white dark:bg-[#1E1E1C] border border-[#E6E1D6] dark:border-[#2E2E2B] text-[#1F2937] dark:text-[#F3F2EE] focus:outline-none focus:ring-2 focus:ring-[#4A6B5D]/35 dark:focus:ring-[#7C9A82]/35 sm:w-44"
        >
          <option value="all">All books ({notes.length})</option>
          {availableBooks.map(({ book, count }) => (
            <option key={book} value={book}>
              {book} ({count})
            </option>
          ))}
        </select>
      </div>

      {/* Subtle count & clear filter link */}
      <div className="flex items-center justify-between px-1 text-[11px] text-[#6B7280] dark:text-[#A3A19A]">
        <span>
          {hasFilters
            ? `${filteredNotes.length} of ${notes.length} ${
                notes.length === 1 ? "reflection" : "reflections"
              }`
            : `${notes.length} ${
                notes.length === 1 ? "reflection" : "reflections"
              }`}
        </span>
        {hasFilters && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setSelectedBook("all");
            }}
            className="text-[#4A6B5D] dark:text-[#7C9A82] hover:underline font-medium"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Notes list */}
      {filteredNotes.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#1E1E1C] border border-[#E6E1D6] dark:border-[#2E2E2B] px-6 py-8 text-center space-y-2">
          <p className="font-serif text-base text-[#1F2937] dark:text-[#F3F2EE]">
            No matching reflections
          </p>
          <p className="text-xs text-[#6B7280] dark:text-[#A3A19A]">
            Try a different keyword or switch back to all books.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredNotes.map((note) => {
            const key = `${note.book}:${note.chapter}`;
            const isExpanded = expandedNoteIds.has(note.id);
            const chapterData = chapterCache[key];
            const isLoadingVerse = loadingChapters.has(key);
            const verseError = chapterErrors[key];
            const dateLabel = formatNoteDate(note.created_at);
            const readerHref = `/reader?book=${encodeURIComponent(
              note.book
            )}&chapter=${note.chapter}&verse=${note.verse_start}`;
            const attachedVerses = chapterData
              ? chapterData.verses.filter(
                  (v) =>
                    v.verse >= note.verse_start && v.verse <= note.verse_end
                )
              : [];

            return (
              <article
                key={note.id}
                className="rounded-2xl bg-white dark:bg-[#1E1E1C] border border-[#E6E1D6] dark:border-[#2E2E2B] px-4 py-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => toggleExpandNote(note)}
                    aria-expanded={isExpanded}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4A6B5D] dark:text-[#7C9A82] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4A6B5D]/40 rounded"
                  >
                    <BookOpenText className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {note.book} {note.chapter} ·{" "}
                      {formatVerseRef(note.verse_start, note.verse_end)}
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-150 ${
                        isExpanded ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {dateLabel && (
                    <span className="text-[11px] text-[#6B7280] dark:text-[#A3A19A] shrink-0">
                      {dateLabel}
                    </span>
                  )}
                </div>

                {isExpanded && (
                  <div className="rounded-xl bg-[#FAF9F6] dark:bg-[#141413] border border-[#E6E1D6] dark:border-[#2E2E2B] px-3 py-2 text-xs leading-relaxed text-[#374151] dark:text-[#D1CFC7]">
                    {isLoadingVerse ? (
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

                <div className="pt-1 flex justify-end">
                  <Link
                    href={readerHref}
                    className="text-[11px] font-medium text-[#4A6B5D] dark:text-[#7C9A82] hover:underline"
                  >
                    Open in Reader →
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
