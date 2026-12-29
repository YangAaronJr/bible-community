"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bookmark,
  Loader2,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import {
  BIBLE_TRANSLATIONS,
  DEFAULT_TRANSLATION,
  TRANSLATION_STORAGE_KEY,
  fetchChapter,
  isValidTranslation,
  type BibleTranslationId,
} from "@/lib/bible/bible-api";
import {
  buildAnchorReaderHref,
  extractAnchorVerseText,
  formatAnchorReference,
  validateAnchorInput,
  type CircleWeeklyAnchor,
} from "@/lib/circle/weekly-anchor";
import { BIBLE_BOOKS } from "@/lib/plans/reading-plans";
import {
  safeGetStorageItem,
  safeSetStorageItem,
} from "@/lib/storage/safe-storage";
import { createClient } from "@/lib/supabase/client";
import type { CircleMemberProfile } from "@/lib/types/circle";

interface PinnedVerseCardProps {
  circleId: string;
  members: CircleMemberProfile[];
  currentUserId: string;
}

export default function PinnedVerseCard({
  circleId,
  members,
  currentUserId,
}: PinnedVerseCardProps) {
  const [anchor, setAnchor] = useState<CircleWeeklyAnchor | null>(null);
  const [verseText, setVerseText] = useState<string>("");
  const [translation, setTranslation] = useState<BibleTranslationId>(() => {
    const saved = safeGetStorageItem(TRANSLATION_STORAGE_KEY);
    return saved && isValidTranslation(saved) ? saved : DEFAULT_TRANSLATION;
  });
  const [loading, setLoading] = useState(true);
  const [loadingVerse, setLoadingVerse] = useState(false);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [book, setBook] = useState("John");
  const [chapter, setChapter] = useState(15);
  const [verseStart, setVerseStart] = useState(5);
  const [verseEnd, setVerseEnd] = useState(5);
  const [modalTranslation, setModalTranslation] =
    useState<BibleTranslationId>(translation);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleSelectTranslation(next: string) {
    if (!isValidTranslation(next)) return;
    setTranslation(next);
    safeSetStorageItem(TRANSLATION_STORAGE_KEY, next);
  }

  const loadAnchor = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("circle_weekly_anchors")
      .select(
        "circle_id, book, chapter, verse_start, verse_end, note, pinned_by, updated_at"
      )
      .eq("circle_id", circleId)
      .maybeSingle();

    setAnchor((data as CircleWeeklyAnchor | null) ?? null);
    setLoading(false);
  }, [circleId]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadAnchor();
    });
    return () => {
      active = false;
    };
  }, [loadAnchor]);

  // Fetch live verse text whenever anchor or preferred translation changes
  useEffect(() => {
    let cancelled = false;
    Promise.resolve()
      .then(async () => {
        if (cancelled) return;
        if (!anchor) {
          setVerseText("");
          setLoadingVerse(false);
          return;
        }
        setLoadingVerse(true);
        const res = await fetchChapter(anchor.book, anchor.chapter, translation);
        if (cancelled) return;
        const text = extractAnchorVerseText(
          res.verses,
          anchor.verse_start,
          anchor.verse_end
        );
        setVerseText(text);
      })
      .catch(() => {
        if (!cancelled) setVerseText("");
      })
      .finally(() => {
        if (!cancelled) setLoadingVerse(false);
      });
    return () => {
      cancelled = true;
    };
  }, [anchor, translation]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving && !deleting) {
        setModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen, saving, deleting]);

  function openModal() {
    if (anchor) {
      setBook(anchor.book);
      setChapter(anchor.chapter);
      setVerseStart(anchor.verse_start);
      setVerseEnd(anchor.verse_end);
      setNote(anchor.note ?? "");
    } else {
      setBook("John");
      setChapter(15);
      setVerseStart(5);
      setVerseEnd(5);
      setNote("");
    }
    setModalTranslation(translation);
    setError(null);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const validationError = validateAnchorInput({
      book,
      chapter,
      verseStart,
      verseEnd,
    });
    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);
    setError(null);
    const supabase = createClient();
    const nowIso = new Date().toISOString();
    const trimmedNote = note.trim() || null;

    const { data, error: saveError } = await supabase
      .from("circle_weekly_anchors")
      .upsert(
        {
          circle_id: circleId,
          book,
          chapter,
          verse_start: verseStart,
          verse_end: verseEnd,
          note: trimmedNote,
          pinned_by: currentUserId,
          updated_at: nowIso,
        },
        { onConflict: "circle_id" }
      )
      .select(
        "circle_id, book, chapter, verse_start, verse_end, note, pinned_by, updated_at"
      )
      .single();

    setSaving(false);
    if (saveError || !data) {
      setError(saveError?.message || "Could not pin verse. Please try again.");
      return;
    }

    setTranslation(modalTranslation);
    safeSetStorageItem(TRANSLATION_STORAGE_KEY, modalTranslation);
    setAnchor(data as CircleWeeklyAnchor);
    setModalOpen(false);
  }

  async function handleClear() {
    if (!anchor || deleting) return;
    setDeleting(true);
    setError(null);
    const supabase = createClient();
    const { error: delError } = await supabase
      .from("circle_weekly_anchors")
      .delete()
      .eq("circle_id", circleId);

    setDeleting(false);
    if (delError) {
      setError(delError.message);
      return;
    }
    setAnchor(null);
    setModalOpen(false);
  }

  const selectedBookMeta =
    BIBLE_BOOKS.find((b) => b.name === book) ?? BIBLE_BOOKS[0];
  const pinnedByName = anchor
    ? members
        .find((m) => m.user_id === anchor.pinned_by)
        ?.display_name.split(" ")[0] || null
    : null;

  if (loading) {
    return null;
  }

  return (
    <>
      {anchor ? (
        <section className="bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#4A6B5D] dark:text-[#7C9A82]">
              <Bookmark className="w-3.5 h-3.5" />
              <span>Verse of the Week</span>
            </span>
            <button
              type="button"
              onClick={openModal}
              aria-label="Edit Verse of the Week"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6B7280] dark:text-[#A1A19A] hover:text-[#4A6B5D] dark:hover:text-[#7C9A82] transition-colors cursor-pointer"
            >
              <Pencil className="w-3 h-3" />
              <span>Edit</span>
            </button>
          </div>

          {loadingVerse ? (
            <div className="space-y-1.5 py-1">
              <div className="h-4 rounded bg-[#F4F1EA] dark:bg-[#262623] animate-pulse w-full" />
              <div className="h-4 rounded bg-[#F4F1EA] dark:bg-[#262623] animate-pulse w-4/5" />
            </div>
          ) : verseText ? (
            <blockquote className="font-editorial text-[16px] leading-relaxed text-[#1F2937] dark:text-[#F3F2EE]">
              &ldquo;{verseText}&rdquo;
            </blockquote>
          ) : null}

          {anchor.note && (
            <p className="text-xs text-[#6B7280] dark:text-[#A1A19A] leading-relaxed">
              {anchor.note}
            </p>
          )}

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-xs font-medium text-[#4A6B5D] dark:text-[#7C9A82] truncate">
                {formatAnchorReference({
                  book: anchor.book,
                  chapter: anchor.chapter,
                  verseStart: anchor.verse_start,
                  verseEnd: anchor.verse_end,
                })}
              </span>
              <select
                value={translation}
                onChange={(e) => handleSelectTranslation(e.target.value)}
                aria-label="Bible translation for Verse of the Week"
                className="px-1.5 py-0.5 rounded-md bg-[#F4F1EA] dark:bg-[#262623] border border-[#E6E1D6] dark:border-[#34342F] text-[10.5px] font-semibold text-[#4A6B5D] dark:text-[#7C9A82] focus:outline-none focus:border-[#4A6B5D] cursor-pointer shrink-0"
              >
                {BIBLE_TRANSLATIONS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.shortLabel}
                  </option>
                ))}
              </select>
              {pinnedByName && (
                <span className="text-[11px] text-[#6B7280] dark:text-[#A1A19A] truncate">
                  · {pinnedByName}
                </span>
              )}
            </div>

            <Link
              href={buildAnchorReaderHref({
                book: anchor.book,
                chapter: anchor.chapter,
                verseStart: anchor.verse_start,
              })}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#4A6B5D] dark:text-[#7C9A82] hover:opacity-80 shrink-0"
            >
              <span>Read in Context</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </section>
      ) : (
        <section className="bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Bookmark className="w-3.5 h-3.5 text-[#4A6B5D] dark:text-[#7C9A82] shrink-0" />
            <span className="text-xs text-[#6B7280] dark:text-[#A1A19A] truncate">
              Pin a Verse of the Week for your circle
            </span>
          </div>
          <button
            type="button"
            onClick={openModal}
            className="text-xs font-semibold text-[#4A6B5D] dark:text-[#7C9A82] hover:opacity-80 shrink-0 cursor-pointer"
          >
            + Pin verse
          </button>
        </section>
      )}

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pin Verse of the Week"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving && !deleting) {
              setModalOpen(false);
            }
          }}
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSave}
            className="w-full max-w-md bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-2xl p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-editorial text-lg font-medium text-[#1F2937] dark:text-[#F3F2EE]">
                {anchor ? "Edit Verse of the Week" : "Pin Verse of the Week"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                disabled={saving || deleting}
                aria-label="Close"
                className="w-7 h-7 rounded-full bg-[#F4F1EA] dark:bg-[#262623] text-[#6B7280] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-xl px-3 py-2">
                {error}
              </p>
            )}

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A19A]">
                  Book
                </span>
                <select
                  value={book}
                  onChange={(e) => {
                    const nextBook = e.target.value;
                    setBook(nextBook);
                    const meta = BIBLE_BOOKS.find((b) => b.name === nextBook);
                    if (meta && chapter > meta.chapters) {
                      setChapter(1);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-[#E6E1D6] dark:border-[#2C2C28] bg-[#FAF9F6] dark:bg-[#141413] text-xs text-[#1F2937] dark:text-[#F3F2EE]"
                >
                  {BIBLE_BOOKS.map((b) => (
                    <option key={b.name} value={b.name}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A19A]">
                  Chapter
                </span>
                <input
                  type="number"
                  min={1}
                  max={selectedBookMeta.chapters}
                  value={chapter}
                  onChange={(e) =>
                    setChapter(Math.max(1, Number(e.target.value) || 1))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#E6E1D6] dark:border-[#2C2C28] bg-[#FAF9F6] dark:bg-[#141413] text-xs text-[#1F2937] dark:text-[#F3F2EE]"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A19A]">
                  From Verse
                </span>
                <input
                  type="number"
                  min={1}
                  max={176}
                  value={verseStart}
                  onChange={(e) => {
                    const v = Math.max(1, Number(e.target.value) || 1);
                    setVerseStart(v);
                    if (verseEnd < v) setVerseEnd(v);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-[#E6E1D6] dark:border-[#2C2C28] bg-[#FAF9F6] dark:bg-[#141413] text-xs text-[#1F2937] dark:text-[#F3F2EE]"
                />
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A19A]">
                  Through Verse
                </span>
                <input
                  type="number"
                  min={verseStart}
                  max={176}
                  value={verseEnd}
                  onChange={(e) =>
                    setVerseEnd(Math.max(verseStart, Number(e.target.value) || verseStart))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#E6E1D6] dark:border-[#2C2C28] bg-[#FAF9F6] dark:bg-[#141413] text-xs text-[#1F2937] dark:text-[#F3F2EE]"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A19A]">
                Bible Version
              </span>
              <select
                value={modalTranslation}
                onChange={(e) => {
                  if (isValidTranslation(e.target.value)) {
                    setModalTranslation(e.target.value);
                  }
                }}
                className="w-full px-3 py-2 rounded-xl border border-[#E6E1D6] dark:border-[#2C2C28] bg-[#FAF9F6] dark:bg-[#141413] text-xs text-[#1F2937] dark:text-[#F3F2EE]"
              >
                {BIBLE_TRANSLATIONS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.shortLabel} — {t.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A19A]">
                Context Note (Optional)
              </span>
              <input
                type="text"
                maxLength={240}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g., Sunday sermon passage or memory verse"
                className="w-full px-3 py-2 rounded-xl border border-[#E6E1D6] dark:border-[#2C2C28] bg-[#FAF9F6] dark:bg-[#141413] text-xs text-[#1F2937] dark:text-[#F3F2EE]"
              />
            </label>

            <div className="flex items-center justify-between gap-2 pt-1">
              {anchor ? (
                <button
                  type="button"
                  disabled={saving || deleting}
                  onClick={() => void handleClear()}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#6B7280] hover:text-red-600 dark:hover:text-red-400 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{deleting ? "Removing..." : "Unpin"}</span>
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={saving || deleting}
                  onClick={() => setModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl border border-[#E6E1D6] dark:border-[#2C2C28] text-xs font-medium text-[#1F2937] dark:text-[#F3F2EE] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || deleting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4A6B5D] hover:bg-[#3D5A4E] dark:bg-[#63826A] dark:hover:bg-[#7C9A82] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{saving ? "Pinning..." : "Pin Verse"}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
