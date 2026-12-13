"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  BookOpenText,
  ChevronDown,
  Highlighter,
  Loader2,
  Trash2,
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
  HIGHLIGHT_COLORS,
  getHighlightSpec,
  groupConsecutiveHighlights,
  type GroupedHighlightItem,
  type RawHighlightRow,
} from "@/lib/bible/verse-actions";
import { formatNoteDate, formatVerseRef } from "@/lib/journey/notes-filter";
import type { SavedBookmarkRow } from "@/components/reader/ReaderBookmarksSheet";
import type { HighlightColor } from "@/lib/types/database";

type SavedFilter = "all" | "bookmarks" | "highlights";

type SavedFeedItem =
  | {
      kind: "bookmark";
      sortTime: number;
      bookmark: SavedBookmarkRow;
    }
  | {
      kind: "highlight";
      sortTime: number;
      highlight: GroupedHighlightItem;
    };

interface JourneySavedViewProps {
  bookmarks: SavedBookmarkRow[];
  highlights: RawHighlightRow[];
  onDeleteBookmark: (bookmarkId: string) => void;
  onDeleteHighlightGroup: (ids: string[]) => void;
}

export default function JourneySavedView({
  bookmarks,
  highlights,
  onDeleteBookmark,
  onDeleteHighlightGroup,
}: JourneySavedViewProps) {
  const [filter, setFilter] = useState<SavedFilter>("all");
  const [colorFilter, setColorFilter] = useState<HighlightColor | "all">("all");
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(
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

  const groupedHighlights = useMemo(
    () => groupConsecutiveHighlights(highlights),
    [highlights]
  );

  const feedItems = useMemo<SavedFeedItem[]>(() => {
    const items: SavedFeedItem[] = [];

    if (filter === "all" || filter === "bookmarks") {
      for (const bookmark of bookmarks) {
        items.push({
          kind: "bookmark",
          sortTime: Date.parse(bookmark.created_at) || 0,
          bookmark,
        });
      }
    }

    if (filter === "all" || filter === "highlights") {
      for (const highlight of groupedHighlights) {
        if (colorFilter !== "all" && highlight.color !== colorFilter) continue;
        items.push({
          kind: "highlight",
          sortTime: Date.parse(highlight.updated_at) || 0,
          highlight,
        });
      }
    }

    return items.sort((a, b) => b.sortTime - a.sortTime);
  }, [bookmarks, groupedHighlights, filter, colorFilter]);

  const totalCount = bookmarks.length + groupedHighlights.length;

  const toggleExpand = (itemKey: string, book: string, chapter: number) => {
    const currentlyExpanded = expandedKeys.has(itemKey);
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(itemKey)) {
        next.delete(itemKey);
      } else {
        next.add(itemKey);
      }
      return next;
    });

    if (currentlyExpanded) return;

    const chKey = `${book}:${chapter}`;
    if (chapterCache[chKey] || loadingChapters.has(chKey)) return;

    const saved = safeGetStorageItem(TRANSLATION_STORAGE_KEY);
    const translation = isValidTranslation(saved) ? saved : DEFAULT_TRANSLATION;

    setLoadingChapters((prev) => new Set(prev).add(chKey));
    fetchChapter(book, chapter, translation)
      .then((data) => {
        setChapterCache((prev) => ({ ...prev, [chKey]: data }));
        setChapterErrors((prev) => {
          if (!prev[chKey]) return prev;
          const next = { ...prev };
          delete next[chKey];
          return next;
        });
      })
      .catch(() => {
        setChapterErrors((prev) => ({
          ...prev,
          [chKey]: "Could not load verse text.",
        }));
      })
      .finally(() => {
        setLoadingChapters((prev) => {
          const next = new Set(prev);
          next.delete(chKey);
          return next;
        });
      });
  };

  if (totalCount === 0) {
    return (
      <div className="rounded-2xl bg-white dark:bg-[#1E1E1C] border border-[#E6E1D6] dark:border-[#2E2E2B] px-6 py-10 text-center space-y-3">
        <div className="mx-auto w-10 h-10 rounded-full bg-[#EBF1EE] dark:bg-[#212B25] flex items-center justify-center text-[#4A6B5D] dark:text-[#7C9A82]">
          <Bookmark className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h2 className="font-serif text-lg font-medium text-[#1F2937] dark:text-[#F3F2EE]">
            No saved passages yet
          </h2>
          <p className="text-xs leading-relaxed text-[#6B7280] dark:text-[#A3A19A] max-w-xs mx-auto">
            Tap any verse in the Bible Reader to highlight or bookmark it — all
            of your saved passages will appear here.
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
      {/* Sub-filter pills */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5">
          {(
            [
              { id: "all", label: `All (${totalCount})` },
              { id: "bookmarks", label: `Bookmarks (${bookmarks.length})` },
              {
                id: "highlights",
                label: `Highlights (${groupedHighlights.length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setFilter(tab.id);
                if (tab.id === "bookmarks") setColorFilter("all");
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                filter === tab.id
                  ? "bg-[#4A6B5D] dark:bg-[#7C9A82] text-white dark:text-[#141413] border-transparent"
                  : "bg-white dark:bg-[#1E1E1C] text-[#6B7280] dark:text-[#A3A19A] border-[#E6E1D6] dark:border-[#2E2E2B] hover:text-[#1F2937] dark:hover:text-[#F3F2EE]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {filter !== "bookmarks" && groupedHighlights.length > 0 && (
          <div className="inline-flex items-center gap-1.5">
            {HIGHLIGHT_COLORS.map((spec) => {
              const active = colorFilter === spec.id;
              return (
                <button
                  key={spec.id}
                  type="button"
                  onClick={() =>
                    setColorFilter((prev) =>
                      prev === spec.id ? "all" : spec.id
                    )
                  }
                  title={`Filter by ${spec.label}`}
                  aria-label={`Filter highlights by ${spec.label}`}
                  aria-pressed={active}
                  className={`w-5 h-5 rounded-full border transition-transform cursor-pointer ${
                    spec.swatchClass
                  } ${
                    active
                      ? "ring-2 ring-offset-1 ring-[#4A6B5D] dark:ring-[#7C9A82] scale-110"
                      : "opacity-80 hover:opacity-100"
                  }`}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Saved Items List */}
      {feedItems.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#1E1E1C] border border-[#E6E1D6] dark:border-[#2E2E2B] px-6 py-8 text-center space-y-2">
          <p className="font-serif text-base text-[#1F2937] dark:text-[#F3F2EE]">
            No items match this filter
          </p>
          <button
            type="button"
            onClick={() => {
              setFilter("all");
              setColorFilter("all");
            }}
            className="text-xs font-medium text-[#4A6B5D] dark:text-[#7C9A82] hover:underline cursor-pointer"
          >
            Show all saved passages
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {feedItems.map((entry) => {
            const isBookmark = entry.kind === "bookmark";
            const itemKey = isBookmark
              ? `bm:${entry.bookmark.id}`
              : `hl:${entry.highlight.key}`;
            const book = isBookmark
              ? entry.bookmark.book
              : entry.highlight.book;
            const chapter = isBookmark
              ? entry.bookmark.chapter
              : entry.highlight.chapter;
            const verseStart = isBookmark
              ? entry.bookmark.verse_start
              : entry.highlight.verse_start;
            const verseEnd = isBookmark
              ? entry.bookmark.verse_end
              : entry.highlight.verse_end;
            const dateLabel = formatNoteDate(
              isBookmark
                ? entry.bookmark.created_at
                : entry.highlight.updated_at
            );
            const highlightSpec = isBookmark
              ? null
              : getHighlightSpec(entry.highlight.color);

            const chKey = `${book}:${chapter}`;
            const isExpanded = expandedKeys.has(itemKey);
            const chapterData = chapterCache[chKey];
            const isLoadingVerse = loadingChapters.has(chKey);
            const verseError = chapterErrors[chKey];
            const attachedVerses = chapterData
              ? chapterData.verses.filter(
                  (v) => v.verse >= verseStart && v.verse <= verseEnd
                )
              : [];

            const readerHref = `/reader?book=${encodeURIComponent(
              book
            )}&chapter=${chapter}&verse=${verseStart}`;

            return (
              <article
                key={itemKey}
                className="rounded-2xl bg-white dark:bg-[#1E1E1C] border border-[#E6E1D6] dark:border-[#2E2E2B] px-4 py-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {isBookmark ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-[#FBF5EE] dark:bg-[#2A231B] text-[#B47B44] dark:text-[#D49B63] shrink-0">
                        <Bookmark className="w-2.5 h-2.5 fill-current" />
                        Bookmark
                      </span>
                    ) : (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium shrink-0 ${
                          highlightSpec?.badgeBgClass ?? ""
                        }`}
                      >
                        <Highlighter className="w-2.5 h-2.5" />
                        {highlightSpec?.label ?? "Highlight"}
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleExpand(itemKey, book, chapter)}
                      aria-expanded={isExpanded}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#1F2937] dark:text-[#F3F2EE] hover:text-[#4A6B5D] dark:hover:text-[#7C9A82] truncate cursor-pointer"
                    >
                      <BookOpenText className="w-3.5 h-3.5 shrink-0 text-[#4A6B5D] dark:text-[#7C9A82]" />
                      <span className="truncate">
                        {book} {chapter} · {formatVerseRef(verseStart, verseEnd)}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                          isExpanded ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {dateLabel && (
                      <span className="text-[11px] text-[#6B7280] dark:text-[#A3A19A]">
                        {dateLabel}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        isBookmark
                          ? onDeleteBookmark(entry.bookmark.id)
                          : onDeleteHighlightGroup(entry.highlight.ids)
                      }
                      aria-label={
                        isBookmark ? "Remove bookmark" : "Remove highlight"
                      }
                      className="p-1 rounded-md text-[#6B7280] hover:text-red-600 dark:text-[#A3A19A] dark:hover:text-red-400 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div
                    className={`rounded-xl border border-[#E6E1D6] dark:border-[#2E2E2B] px-3 py-2 text-xs leading-relaxed text-[#374151] dark:text-[#D1CFC7] ${
                      highlightSpec
                        ? highlightSpec.verseBgClass
                        : "bg-[#FAF9F6] dark:bg-[#141413]"
                    }`}
                  >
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

                <div className="flex justify-end">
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
