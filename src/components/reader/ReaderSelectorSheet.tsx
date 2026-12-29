"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  ExternalLink,
  HardDrive,
  Headphones,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  BIBLE_TRANSLATIONS,
  getTranslationMeta,
  type BibleTranslationId,
} from "@/lib/bible/bible-api";
import {
  clearOfflineChapterCache,
  getOfflineCacheStats,
} from "@/lib/bible/chapter-cache";
import { BIBLE_BOOKS } from "@/lib/plans/reading-plans";
import {
  MAX_READER_TEXT_SCALE,
  MIN_READER_TEXT_SCALE,
  READER_FONT_OPTIONS,
  READER_LINE_SPACING_OPTIONS,
  READER_TEXT_SCALE_STEP,
  clampReaderTextScale,
  type ReaderFontId,
  type ReaderLineSpacingId,
} from "@/lib/ui/reader-font";

const ALPHABETICAL_TRANSLATIONS = [...BIBLE_TRANSLATIONS].sort((a, b) =>
  a.shortLabel.localeCompare(b.shortLabel)
);

export type ReaderSelectorType = "book" | "chapter" | "translation" | "font";

interface ReaderSelectorSheetProps {
  openSelector: ReaderSelectorType | null;
  book: string;
  chapter: number;
  totalChapters: number;
  translation: BibleTranslationId;
  readerFont?: ReaderFontId;
  readerTextScale?: number;
  readerLineSpacing?: ReaderLineSpacingId;
  onSelectBook: (bookName: string) => void;
  onSelectChapter: (chapterNum: number) => void;
  onSelectTranslation: (translationId: BibleTranslationId) => void;
  onSelectFont?: (fontId: ReaderFontId) => void;
  onSelectTextScale?: (scale: number) => void;
  onSelectLineSpacing?: (spacing: ReaderLineSpacingId) => void;
  onClose: () => void;
}

/**
 * Custom dark-mode-compatible bottom drawer / centered modal selector
 * replacing native <select> elements for Book, Chapter, and Translation.
 */
export default function ReaderSelectorSheet(props: ReaderSelectorSheetProps) {
  if (!props.openSelector) return null;
  return (
    <ReaderSelectorSheetInner
      key={props.openSelector}
      {...props}
      openSelector={props.openSelector}
    />
  );
}

function ReaderSelectorSheetInner({
  openSelector,
  book,
  chapter,
  totalChapters,
  translation,
  readerFont = "editorial",
  readerTextScale = 1,
  readerLineSpacing = "cozy",
  onSelectBook,
  onSelectChapter,
  onSelectTranslation,
  onSelectFont,
  onSelectTextScale,
  onSelectLineSpacing,
  onClose,
}: Omit<ReaderSelectorSheetProps, "openSelector"> & {
  openSelector: ReaderSelectorType;
}) {
  const [bookQuery, setBookQuery] = useState("");
  const [translationQuery, setTranslationQuery] = useState("");
  const [testamentFilter, setTestamentFilter] = useState<"ALL" | "OT" | "NT">(
    "ALL"
  );
  const [cachedChapters, setCachedChapters] = useState<number | null>(null);
  const [clearingCache, setClearingCache] = useState(false);
  const activeItemRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (openSelector !== "translation") return;
    let active = true;
    void getOfflineCacheStats().then((stats) => {
      if (active) setCachedChapters(stats.chapterCount);
    });
    return () => {
      active = false;
    };
  }, [openSelector]);

  async function handleClearOfflineCache() {
    setClearingCache(true);
    try {
      await clearOfflineChapterCache();
      setCachedChapters(0);
    } finally {
      setClearingCache(false);
    }
  }

  const activeTranslationMeta = getTranslationMeta(translation);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);

    // Scroll active book, chapter, or translation into view when sheet opens
    // (skip on Appearance sheet so Text Size always stays at the top)
    const raf =
      openSelector !== "font"
        ? requestAnimationFrame(() => {
            activeItemRef.current?.scrollIntoView({ block: "center" });
          })
        : null;

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (raf !== null) cancelAnimationFrame(raf);
    };
  }, [onClose, openSelector]);

  const title =
    openSelector === "book"
      ? "Select Book"
      : openSelector === "chapter"
        ? `Select Chapter · ${book}`
        : openSelector === "font"
          ? "Reading Appearance"
          : "Bible Version";

  const normalizedQuery = bookQuery.trim().toLowerCase();
  const filteredBooks = BIBLE_BOOKS.filter((b) => {
    if (testamentFilter !== "ALL" && b.testament !== testamentFilter) {
      return false;
    }
    if (normalizedQuery && !b.name.toLowerCase().includes(normalizedQuery)) {
      return false;
    }
    return true;
  });

  const normalizedTranslationQuery = translationQuery.trim().toLowerCase();
  const filteredTranslations = ALPHABETICAL_TRANSLATIONS.filter((t) => {
    if (!normalizedTranslationQuery) return true;
    return (
      t.shortLabel.toLowerCase().includes(normalizedTranslationQuery) ||
      t.id.toLowerCase().includes(normalizedTranslationQuery) ||
      t.name.toLowerCase().includes(normalizedTranslationQuery)
    );
  });

  const isAppearanceSheet = openSelector === "font";

  return (
    <div
      className={
        isAppearanceSheet
          ? "fixed inset-0 z-50 bg-black/15 flex items-end justify-center p-0 sm:p-4"
          : "fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      }
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={`w-full sm:max-w-md bg-[#FAF9F6] dark:bg-[#1E1E1C]! border border-[#E6E1D6] rounded-t-3xl sm:rounded-2xl shadow-xl flex flex-col overflow-hidden ${
          isAppearanceSheet ? "max-h-[46vh]" : "max-h-[82vh]"
        }`}
      >
        {/* Mobile Drawer Handle */}
        <div className="w-10 h-1 rounded-full bg-[#E6E1D6] mx-auto mt-2.5 sm:hidden shrink-0" />

        {/* Sheet Header */}
        <div className="px-5 py-3.5 border-b border-[#E6E1D6] flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="font-editorial text-lg font-medium text-[#1F2937]">
              {title}
            </h2>
            {openSelector === "chapter" && (
              <p className="text-[11px] text-[#6B7280]">
                {totalChapters} {totalChapters === 1 ? "chapter" : "chapters"}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close selector"
            className="w-9 h-9 rounded-full hover:bg-[#F4F1EA] text-[#6B7280] hover:text-[#1F2937] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Book Filter Controls */}
        {openSelector === "book" && (
          <div className="px-4 pt-3 pb-2 border-b border-[#E6E1D6] space-y-2.5 shrink-0">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 pointer-events-none" />
              <input
                type="text"
                value={bookQuery}
                onChange={(e) => setBookQuery(e.target.value)}
                placeholder="Filter books..."
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#F4F1EA] border border-[#E6E1D6] text-xs text-[#1F2937] placeholder-[#6B7280] focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: "ALL", label: "All (66)" },
                  { id: "OT", label: "Old Testament" },
                  { id: "NT", label: "New Testament" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTestamentFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                    testamentFilter === tab.id
                      ? "bg-[#4A6B5D] text-white"
                      : "bg-[#F4F1EA] text-[#6B7280] hover:text-[#1F2937]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Translation Search Bar */}
        {openSelector === "translation" && (
          <div className="px-4 py-3 border-b border-[#E6E1D6] shrink-0">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 pointer-events-none" />
              <input
                type="text"
                value={translationQuery}
                onChange={(e) => setTranslationQuery(e.target.value)}
                placeholder="Search versions (e.g. ESV, NIV, NASB)..."
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#F4F1EA] border border-[#E6E1D6] text-xs text-[#1F2937] placeholder-[#6B7280] focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* Scrollable Selection Body */}
        <div className="flex-1 overflow-y-auto p-4 pb-6">
          {openSelector === "book" && (
            <div className="grid grid-cols-2 gap-2">
              {filteredBooks.map((b) => {
                const isActive = b.name === book;
                return (
                  <button
                    key={b.name}
                    ref={isActive ? activeItemRef : undefined}
                    type="button"
                    onClick={() => {
                      onSelectBook(b.name);
                      onClose();
                    }}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isActive
                        ? "bg-[#EBF1EE] border-[#CFE0D6] text-[#4A6B5D] font-semibold"
                        : "bg-white dark:bg-[#252522]! border-[#E6E1D6] text-[#1F2937] hover:bg-[#F4F1EA]"
                    }`}
                  >
                    <span className="text-xs truncate">{b.name}</span>
                    <span className="text-[10px] text-[#6B7280] shrink-0">
                      {b.chapters}
                    </span>
                  </button>
                );
              })}
              {filteredBooks.length === 0 && (
                <p className="col-span-2 py-8 text-center text-xs text-[#6B7280]">
                  No books match &ldquo;{bookQuery}&rdquo;.
                </p>
              )}
            </div>
          )}

          {openSelector === "chapter" && (
            <div className="grid grid-cols-5 sm:grid-cols-6 gap-2">
              {Array.from({ length: totalChapters }, (_, i) => i + 1).map(
                (ch) => {
                  const isActive = ch === chapter;
                  return (
                    <button
                      key={ch}
                      ref={isActive ? activeItemRef : undefined}
                      type="button"
                      onClick={() => {
                        onSelectChapter(ch);
                        onClose();
                      }}
                      className={`min-h-[44px] rounded-xl text-xs font-medium flex items-center justify-center transition-colors cursor-pointer ${
                        isActive
                          ? "bg-[#4A6B5D] text-white font-semibold"
                          : "bg-white dark:bg-[#252522]! border border-[#E6E1D6] text-[#1F2937] hover:bg-[#F4F1EA]"
                      }`}
                    >
                      {ch}
                    </button>
                  );
                }
              )}
            </div>
          )}

          {openSelector === "font" && (
            <div className="space-y-4">
              {/* Text Size Stepper */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#6B7280]">
                    Text Size
                  </span>
                  {readerTextScale !== 1 && (
                    <button
                      type="button"
                      onClick={() => onSelectTextScale?.(1)}
                      className="text-[11px] font-medium text-[#4A6B5D] hover:opacity-80 cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 items-center gap-2 bg-white dark:bg-[#252522]! border border-[#E6E1D6] rounded-xl p-1.5">
                  <button
                    type="button"
                    disabled={readerTextScale <= MIN_READER_TEXT_SCALE}
                    onClick={() =>
                      onSelectTextScale?.(
                        clampReaderTextScale(
                          readerTextScale - READER_TEXT_SCALE_STEP
                        )
                      )
                    }
                    aria-label="Decrease text size"
                    className="py-1.5 rounded-lg bg-[#F4F1EA] dark:bg-[#1E1E1C]! hover:bg-[#EAE5DA] text-xs font-semibold text-[#1F2937] disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    A−
                  </button>
                  <span className="text-center text-xs font-semibold text-[#4A6B5D] tabular-nums">
                    {Math.round(readerTextScale * 100)}%
                  </span>
                  <button
                    type="button"
                    disabled={readerTextScale >= MAX_READER_TEXT_SCALE}
                    onClick={() =>
                      onSelectTextScale?.(
                        clampReaderTextScale(
                          readerTextScale + READER_TEXT_SCALE_STEP
                        )
                      )
                    }
                    aria-label="Increase text size"
                    className="py-1.5 rounded-lg bg-[#F4F1EA] dark:bg-[#1E1E1C]! hover:bg-[#EAE5DA] text-sm font-semibold text-[#1F2937] disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    A+
                  </button>
                </div>
              </div>

              {/* Line Spacing Selector */}
              <div className="space-y-1.5">
                <span className="block px-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  Line Spacing
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {READER_LINE_SPACING_OPTIONS.map((opt) => {
                    const active = opt.id === readerLineSpacing;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onSelectLineSpacing?.(opt.id)}
                        className={`py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                          active
                            ? "bg-[#EBF1EE] border-[#CFE0D6] text-[#4A6B5D] font-semibold"
                            : "bg-white dark:bg-[#252522]! border-[#E6E1D6] text-[#1F2937] hover:bg-[#F4F1EA]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Font Family Selector */}
              <div className="space-y-1.5">
                <span className="block px-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  Font
                </span>
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {READER_FONT_OPTIONS.map((opt) => {
                    const isActive = opt.id === readerFont;
                    return (
                      <button
                        key={opt.id}
                        ref={isActive ? activeItemRef : undefined}
                        type="button"
                        onClick={() => onSelectFont?.(opt.id)}
                        style={{ fontFamily: opt.fontFamily }}
                        className={`px-3 py-1.5 rounded-xl border text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          isActive
                            ? "bg-[#EBF1EE] border-[#CFE0D6] text-[#4A6B5D] font-semibold"
                            : "bg-white dark:bg-[#252522]! border-[#E6E1D6] text-[#1F2937] hover:bg-[#F4F1EA]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {openSelector === "translation" && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                {filteredTranslations.map((t) => {
                  const isActive = t.id === translation;
                  return (
                    <button
                      key={t.id}
                      ref={isActive ? activeItemRef : undefined}
                      type="button"
                      onClick={() => {
                        onSelectTranslation(t.id);
                        onClose();
                      }}
                      className={`w-full min-h-[52px] px-4 py-2.5 rounded-xl border flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                        isActive
                          ? "bg-[#EBF1EE] border-[#CFE0D6] text-[#4A6B5D]"
                          : "bg-white dark:bg-[#252522]! border-[#E6E1D6] text-[#1F2937] hover:bg-[#F4F1EA]"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold">
                            {t.shortLabel}
                          </span>
                          {t.hasAudio && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#EBF1EE] text-[10px] font-medium text-[#4A6B5D]">
                              <Headphones className="w-2.5 h-2.5" />
                              Audio
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#6B7280] truncate">
                          {t.name} · {t.licenseLabel}
                        </div>
                      </div>
                      {isActive && <Check className="w-4 h-4 shrink-0" />}
                    </button>
                  );
                })}
                {filteredTranslations.length === 0 && (
                  <p className="py-8 text-center text-xs text-[#6B7280]">
                    No versions match &ldquo;{translationQuery}&rdquo;.
                  </p>
                )}
              </div>

              {/* Offline Cache & Translation Attribution */}
              <div className="rounded-xl border border-[#E6E1D6] bg-[#F4F1EA]/70 dark:bg-[#252522]/70! p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[11px] text-[#1F2937]">
                    <HardDrive className="w-3.5 h-3.5 text-[#4A6B5D] shrink-0" />
                    <span>
                      Offline cache:{" "}
                      <strong className="font-semibold">
                        {cachedChapters === null
                          ? "Checking..."
                          : `${cachedChapters} ${cachedChapters === 1 ? "chapter" : "chapters"}`}
                      </strong>
                    </span>
                  </div>
                  {cachedChapters !== null && cachedChapters > 0 && (
                    <button
                      type="button"
                      disabled={clearingCache}
                      onClick={() => void handleClearOfflineCache()}
                      className="inline-flex items-center gap-1 text-[11px] text-[#6B7280] hover:text-[#1F2937] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3 h-3" />
                      {clearingCache ? "Clearing..." : "Clear"}
                    </button>
                  )}
                </div>
                <p className="text-[11px] leading-relaxed text-[#6B7280]">
                  Most chapters you read are saved locally on this device for
                  offline reading (ESV requires an internet connection).{" "}
                  <a
                    href={activeTranslationMeta.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-0.5 text-[#4A6B5D] hover:underline"
                  >
                    {activeTranslationMeta.shortLabel} License
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                  .
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
