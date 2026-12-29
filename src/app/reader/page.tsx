"use client";

import { Suspense, useEffect, useMemo, useState, useCallback, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Headphones,
  Loader2,
  MessageSquare,
  Pause,
} from "lucide-react";
import Avatar from "@/components/ui/Avatar";
import Navbar from "@/components/ui/Navbar";
import { ThemeSettingsCluster } from "@/components/ui/QuietPageHeader";
import {
  AUDIO_CHAPTER_CHANGE_EVENT,
  useAudioBible,
} from "@/components/reader/AudioBibleProvider";
import ChapterFellowshipSheet from "@/components/reader/ChapterFellowshipSheet";
import { FellowshipAvatarPill } from "@/components/reader/FellowshipMarginElements";
import VerseNotesDrawer, {
  type EnrichedVerseNote,
} from "@/components/reader/VerseNotesDrawer";
import VerseActionTray from "@/components/reader/VerseActionTray";
import ReaderBookmarksSheet, {
  type SavedBookmarkRow,
} from "@/components/reader/ReaderBookmarksSheet";
import ReaderSelectorSheet, {
  type ReaderSelectorType,
} from "@/components/reader/ReaderSelectorSheet";
import {
  BIBLE_TRANSLATIONS,
  DEFAULT_TRANSLATION,
  TRANSLATION_STORAGE_KEY,
  fetchChapter,
  getTranslationMeta,
  isValidTranslation,
  prefetchChapter,
  type BibleTranslationId,
  type BibleVerse,
} from "@/lib/bible/bible-api";
import {
  getHighlightSpec,
  getSelectionRange,
} from "@/lib/bible/verse-actions";
import {
  filterFellowshipNotes,
  getUniqueAuthors,
  isFellowshipNote,
  partitionChapterNotes,
  readShowFellowshipMarginsPref,
  writeShowFellowshipMarginsPref,
  type FellowshipFilter,
} from "@/lib/bible/fellowship-margins";
import type { HighlightColor } from "@/lib/types/database";
import {
  BIBLE_BOOKS,
  READING_PLAN_PRESETS,
  chapterKey,
  getScheduleSequence,
  isPresetPlanId,
  parseSharedPlan,
  resolveUnifiedPlanSequence,
  type ChapterRef,
  type CustomScheduleSlot,
} from "@/lib/plans/reading-plans";
import {
  computePlanProgress,
  makePlanKey,
  planContainsChapter,
  resolveReaderCompletionStatus,
  shouldRecordPlanCompletion,
} from "@/lib/plans/plan-lifecycle";
import {
  DEFAULT_READER_FONT,
  DEFAULT_READER_LINE_SPACING,
  READER_FONT_STORAGE_KEY,
  READER_LINE_SPACING_STORAGE_KEY,
  READER_TEXT_SCALE_STORAGE_KEY,
  clampReaderTextScale,
  getReaderFontOption,
  getReaderLineSpacingOption,
  isValidReaderFont,
  isValidReaderLineSpacing,
  type ReaderFontId,
  type ReaderLineSpacingId,
} from "@/lib/ui/reader-font";
import { createClient } from "@/lib/supabase/client";

interface CircleSummary {
  id: string;
  name: string;
}

function clampChapter(bookName: string, rawChapter: number): number {
  const meta = BIBLE_BOOKS.find((b) => b.name === bookName) || BIBLE_BOOKS[0];
  const parsed = Number.isFinite(rawChapter) ? Math.floor(rawChapter) : 1;
  return Math.max(1, Math.min(meta.chapters, parsed || 1));
}

type VerseSegment =
  | { kind: "single"; verse: BibleVerse }
  | {
      kind: "range";
      start: number;
      end: number;
      verses: BibleVerse[];
      rangeNotes: EnrichedVerseNote[];
    };

function buildVerseSegments(
  verses: BibleVerse[],
  notes: EnrichedVerseNote[]
): VerseSegment[] {
  const multiNotes = notes
    .filter((n) => n.verse_end > n.verse_start)
    .sort((a, b) => a.verse_start - b.verse_start || b.verse_end - a.verse_end);

  const mergedSpans: Array<{ start: number; end: number }> = [];
  for (const n of multiNotes) {
    const prev = mergedSpans[mergedSpans.length - 1];
    if (prev && n.verse_start <= prev.end) {
      prev.end = Math.max(prev.end, n.verse_end);
    } else {
      mergedSpans.push({ start: n.verse_start, end: n.verse_end });
    }
  }

  const segments: VerseSegment[] = [];
  let spanIdx = 0;
  let i = 0;

  while (i < verses.length) {
    const v = verses[i];
    while (spanIdx < mergedSpans.length && mergedSpans[spanIdx].end < v.verse) {
      spanIdx++;
    }
    const activeSpan = mergedSpans[spanIdx];
    if (activeSpan && v.verse >= activeSpan.start && v.verse <= activeSpan.end) {
      const spanVerses: BibleVerse[] = [];
      while (i < verses.length && verses[i].verse <= activeSpan.end) {
        spanVerses.push(verses[i]);
        i++;
      }
      const rangeNotes = multiNotes.filter(
        (n) => n.verse_start <= activeSpan.end && n.verse_end >= activeSpan.start
      );
      segments.push({
        kind: "range",
        start: activeSpan.start,
        end: activeSpan.end,
        verses: spanVerses,
        rangeNotes,
      });
    } else {
      segments.push({ kind: "single", verse: v });
      i++;
    }
  }

  return segments;
}

function ReaderContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const rawBook = searchParams.get("book") || "John";
  const initialBook = BIBLE_BOOKS.some((b) => b.name === rawBook)
    ? rawBook
    : "John";
  const initialChapter = clampChapter(
    initialBook,
    Number(searchParams.get("chapter"))
  );

  const [book, setBook] = useState(initialBook);
  const [chapter, setChapter] = useState(initialChapter);
  const [translation, setTranslation] =
    useState<BibleTranslationId>(DEFAULT_TRANSLATION);
  const [readerFont, setReaderFont] =
    useState<ReaderFontId>(DEFAULT_READER_FONT);
  const [readerTextScale, setReaderTextScale] = useState<number>(1);
  const [readerLineSpacing, setReaderLineSpacing] =
    useState<ReaderLineSpacingId>(DEFAULT_READER_LINE_SPACING);
  const [servedTranslationId, setServedTranslationId] =
    useState<BibleTranslationId>(DEFAULT_TRANSLATION);
  const [translationReady, setTranslationReady] = useState(false);
  const [verses, setVerses] = useState<BibleVerse[]>([]);
  const [loadingText, setLoadingText] = useState(true);
  const [textError, setTextError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const metadataRequestIdRef = useRef(0);

  // Restore saved translation preference from localStorage
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const saved = localStorage.getItem(TRANSLATION_STORAGE_KEY);
        if (isValidTranslation(saved)) {
          setTranslation(saved);
        }
        const savedFont = localStorage.getItem(READER_FONT_STORAGE_KEY);
        if (isValidReaderFont(savedFont)) {
          setReaderFont(savedFont);
        }
        const savedScale = localStorage.getItem(READER_TEXT_SCALE_STORAGE_KEY);
        if (savedScale) {
          const parsedScale = Number(savedScale);
          if (Number.isFinite(parsedScale)) {
            setReaderTextScale(clampReaderTextScale(parsedScale));
          }
        }
        const savedSpacing = localStorage.getItem(
          READER_LINE_SPACING_STORAGE_KEY
        );
        if (isValidReaderLineSpacing(savedSpacing)) {
          setReaderLineSpacing(savedSpacing);
        }
      } catch {
        // Ignore storage read errors
      } finally {
        if (active) setTranslationReady(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // User, Circles, Notes, Highlights & Bookmarks
  const [userId, setUserId] = useState<string | null>(null);
  const [circles, setCircles] = useState<CircleSummary[]>([]);
  const [activeCircleId, setActiveCircleId] = useState<string | null>(null);
  const [notes, setNotes] = useState<EnrichedVerseNote[]>([]);
  const [highlightsByVerse, setHighlightsByVerse] = useState<
    Record<number, HighlightColor>
  >({});
  const [bookmarks, setBookmarks] = useState<SavedBookmarkRow[]>([]);
  const [bookmarksOpen, setBookmarksOpen] = useState(false);

  // "Borrowed Bible" Fellowship Margins state
  const [showFellowshipMargins, setShowFellowshipMargins] = useState(true);
  const [fellowshipFilter, setFellowshipFilter] = useState<FellowshipFilter>({
    kind: "all",
  });
  const [fellowshipSheetOpen, setFellowshipSheetOpen] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        setShowFellowshipMargins(readShowFellowshipMarginsPref());
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleToggleFellowshipMargins = useCallback(() => {
    setShowFellowshipMargins((prev) => {
      const next = !prev;
      writeShowFellowshipMarginsPref(next);
      return next;
    });
  }, []);

  // Completion status
  const [completionState, setCompletionState] = useState<{
    completed: boolean;
    physical: boolean;
  }>({ completed: false, physical: false });
  const [chapterInActivePlan, setChapterInActivePlan] = useState(false);
  const [savingCompletion, setSavingCompletion] = useState(false);

  // Multi-verse selection (YouVersion-style), Reflect drawer & selector sheet
  const [selectedVerseNumbers, setSelectedVerseNumbers] = useState<number[]>(
    []
  );
  const [reflectTarget, setReflectTarget] = useState<{
    start: number;
    end: number;
    verseText: string;
  } | null>(null);
  const [savingHighlight, setSavingHighlight] = useState(false);
  const [savingBookmark, setSavingBookmark] = useState(false);
  const [focusVerse, setFocusVerse] = useState<number | null>(() => {
    const raw = Number(searchParams.get("verse"));
    return Number.isInteger(raw) && raw >= 1 ? raw : null;
  });
  const [openSelector, setOpenSelector] = useState<ReaderSelectorType | null>(
    null
  );
  const closeSelector = useCallback(() => setOpenSelector(null), []);
  const {
    track: audioTrack,
    isPlaying: audioIsPlaying,
    isLoading: audioIsLoading,
    playChapter: playAudioChapter,
    togglePlayPause: toggleAudioPlayPause,
    setMiniPlayerSuppressed,
  } = useAudioBible();
  const expectedAudioTranslationId: BibleTranslationId =
    getTranslationMeta(translation).hasAudio ? translation : "BSB";
  const isCurrentChapterAudio =
    audioTrack?.book === book &&
    audioTrack?.chapter === chapter &&
    audioTrack?.audioTranslationId === expectedAudioTranslationId;

  const handleTranslationChange = (next: BibleTranslationId) => {
    setTranslation(next);
    const meta = getTranslationMeta(next);
    try {
      localStorage.setItem(TRANSLATION_STORAGE_KEY, next);
    } catch {
      // Ignore storage write errors
    }

    // If audio is currently open on this chapter and the target audio translation changed
    // (e.g. BSB <-> KJV), seamlessly switch the Audio Bible track to match.
    const nextAudioId: BibleTranslationId = meta.hasAudio ? meta.id : "BSB";
    if (
      audioTrack &&
      audioTrack.book === book &&
      audioTrack.chapter === chapter &&
      audioTrack.audioTranslationId !== nextAudioId
    ) {
      void playAudioChapter({
        book,
        chapter,
        translation: next,
        autoPlay: audioIsPlaying,
      });
    }
  };

  useEffect(() => {
    setMiniPlayerSuppressed(selectedVerseNumbers.length > 0);
    return () => setMiniPlayerSuppressed(false);
  }, [selectedVerseNumbers.length, setMiniPlayerSuppressed]);

  // Sync URL query params if changed externally
  const bookRef = useRef(book);
  const chapterRef = useRef(chapter);
  useEffect(() => {
    bookRef.current = book;
    chapterRef.current = chapter;
  }, [book, chapter]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      const qBook = searchParams.get("book");
      const hasValidBook = Boolean(
        qBook && BIBLE_BOOKS.some((b) => b.name === qBook)
      );
      const resolvedBook = hasValidBook && qBook ? qBook : bookRef.current;
      const rawChapterParam = searchParams.get("chapter");
      const resolvedChapter =
        rawChapterParam !== null
          ? clampChapter(resolvedBook, Number(rawChapterParam))
          : hasValidBook && qBook
            ? clampChapter(qBook, chapterRef.current)
            : chapterRef.current;

      if (
        resolvedBook !== bookRef.current ||
        resolvedChapter !== chapterRef.current
      ) {
        setNotes([]);
        setHighlightsByVerse({});
        setFellowshipFilter({ kind: "all" });
        setFellowshipSheetOpen(false);
      }

      if (hasValidBook && qBook) {
        setBook(qBook);
      }
      if (rawChapterParam !== null) {
        setChapter(resolvedChapter);
      } else if (hasValidBook && qBook) {
        setChapter(resolvedChapter);
      }
      const rawVerseParam = Number(searchParams.get("verse"));
      if (Number.isInteger(rawVerseParam) && rawVerseParam >= 1) {
        setFocusVerse(rawVerseParam);
      }
    });
    return () => {
      active = false;
    };
  }, [searchParams]);

  // Load Bible chapter text via helloao.org with bible-api.com fallback
  useEffect(() => {
    if (!translationReady) return;
    let cancelled = false;

    Promise.resolve().then(() => {
      if (cancelled) return;
      setLoadingText(true);
      setTextError(null);

      fetchChapter(book, chapter, translation)
        .then((res) => {
          if (!cancelled) {
            setVerses(res.verses);
            if (res.translation_id && isValidTranslation(res.translation_id)) {
              setServedTranslationId(res.translation_id);
            } else {
              setServedTranslationId(translation);
            }
            setLoadingText(false);

            // Quietly prefetch the next chapter into IndexedDB for instant offline navigation
            const bIdx = BIBLE_BOOKS.findIndex((b) => b.name === book);
            const bMeta = bIdx >= 0 ? BIBLE_BOOKS[bIdx] : null;
            if (bMeta) {
              if (chapter < bMeta.chapters) {
                void prefetchChapter(book, chapter + 1, translation);
              } else if (bIdx + 1 < BIBLE_BOOKS.length) {
                void prefetchChapter(BIBLE_BOOKS[bIdx + 1].name, 1, translation);
              }
            }
          }
        })
        .catch((err: unknown) => {
          if (!cancelled) {
            setTextError(
              err instanceof Error
                ? err.message
                : "Failed to load chapter text."
            );
            setLoadingText(false);
          }
        });
    });

    return () => {
      cancelled = true;
    };
  }, [book, chapter, translation, translationReady, retryNonce]);

  // Smoothly scroll to ?verse=N once chapter text finishes loading
  useEffect(() => {
    if (loadingText || !focusVerse || verses.length === 0) return;
    const targetEl = document.querySelector<HTMLElement>(
      `[data-verse="${focusVerse}"]`
    );
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    const timer = setTimeout(() => setFocusVerse(null), 2200);
    return () => clearTimeout(timer);
  }, [loadingText, focusVerse, verses]);

  // Load user's saved bookmarks
  const loadBookmarks = useCallback(async (uid: string) => {
    const supabase = createClient();
    const { data } = await supabase
      .from("verse_bookmarks")
      .select("id, book, chapter, verse_start, verse_end, created_at")
      .eq("user_id", uid)
      .order("created_at", { ascending: false });
    setBookmarks(data || []);
  }, []);

  // Load user & circles
  useEffect(() => {
    let cancelled = false;
    async function initUserAndCircles() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (cancelled || !user) return;
      setUserId(user.id);
      void loadBookmarks(user.id);

      const { data: memberships } = await supabase
        .from("circle_members")
        .select("circle_id")
        .eq("user_id", user.id);

      if (cancelled) return;
      const ids = (memberships || []).map((m) => m.circle_id);
      if (ids.length > 0) {
        const { data: circleRows } = await supabase
          .from("circles")
          .select("id, name")
          .in("id", ids);
        if (cancelled) return;
        const list = circleRows || [];
        setCircles(list);
        const saved =
          typeof window !== "undefined"
            ? localStorage.getItem("active_circle_id")
            : null;
        const chosen = list.find((c) => c.id === saved) || list[0] || null;
        if (chosen) setActiveCircleId(chosen.id);
      }
    }
    initUserAndCircles();
    return () => {
      cancelled = true;
    };
  }, [loadBookmarks]);

  const resolveActivePlansForReader = useCallback(
    async (
      supabase: ReturnType<typeof createClient>,
      uid: string
    ): Promise<{ planKey: string; title: string; sequence: ChapterRef[] }[]> => {
      const circleIds = circles.map((c) => c.id);
      const [{ data: activeSched }, { data: profileRow }, { data: circleRows }] =
        await Promise.all([
          supabase
            .from("custom_schedules")
            .select("id, title, schedule_items")
            .eq("user_id", uid)
            .eq("is_active", true)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
          supabase
            .from("profiles")
            .select("active_plan_id, plan_resting")
            .eq("id", uid)
            .maybeSingle(),
          circleIds.length > 0
            ? supabase
                .from("circles")
                .select("id, name, shared_plan_id")
                .in("id", circleIds)
                .not("shared_plan_id", "is", null)
            : activeCircleId
              ? supabase
                  .from("circles")
                  .select("id, name, shared_plan_id")
                  .eq("id", activeCircleId)
                  .not("shared_plan_id", "is", null)
              : Promise.resolve({ data: null }),
        ]);

      const plans: { planKey: string; title: string; sequence: ChapterRef[] }[] = [];

      if (!profileRow?.plan_resting) {
        if (activeSched?.id) {
          const slots = Array.isArray(activeSched.schedule_items)
            ? (activeSched.schedule_items as unknown as CustomScheduleSlot[])
            : [];
          plans.push({
            planKey: makePlanKey("custom", activeSched.id),
            title: activeSched.title || "Custom Plan",
            sequence: getScheduleSequence(slots),
          });
        } else {
          const presetId = isPresetPlanId(profileRow?.active_plan_id)
            ? profileRow.active_plan_id
            : "nt-90";
          const preset =
            READING_PLAN_PRESETS.find((p) => p.id === presetId) ||
            READING_PLAN_PRESETS[0];
          plans.push({
            planKey: makePlanKey("preset", preset.id),
            title: preset.title,
            sequence: preset.sequence,
          });
        }
      }

      const orderedCircles = [...(circleRows || [])].sort((a, b) => {
        if (a.id === activeCircleId) return -1;
        if (b.id === activeCircleId) return 1;
        return 0;
      });
      const chosenCircle = orderedCircles[0] ?? null;

      if (chosenCircle?.id && chosenCircle.shared_plan_id) {
        const parsed = parseSharedPlan(chosenCircle.shared_plan_id);
        if (parsed?.kind === "preset") {
          plans.push({
            planKey: makePlanKey("circle", chosenCircle.id),
            title: `${chosenCircle.name}: ${parsed.preset.title}`,
            sequence: parsed.preset.sequence,
          });
        } else if (parsed?.kind === "custom") {
          plans.push({
            planKey: makePlanKey("circle", chosenCircle.id),
            title: `${chosenCircle.name}: ${parsed.custom.title}`,
            sequence: resolveUnifiedPlanSequence({
              presetId: null,
              books: parsed.custom.books,
            }),
          });
        }
      }

      return plans;
    },
    [activeCircleId, circles]
  );

  // Load chapter completion state, private highlights + circle verse notes
  const loadChapterMetadata = useCallback(async () => {
    if (!userId) return;
    const reqId = ++metadataRequestIdRef.current;
    const supabase = createClient();

    const [{ data: prog }, { data: highlightRows }, activePlans] =
      await Promise.all([
        supabase
          .from("reading_progress")
          .select("read_in_physical_bible")
          .eq("user_id", userId)
          .eq("book", book)
          .eq("chapter", chapter)
          .maybeSingle(),
        supabase
          .from("verse_highlights")
          .select("verse, color")
          .eq("user_id", userId)
          .eq("book", book)
          .eq("chapter", chapter),
        resolveActivePlansForReader(supabase, userId),
      ]);
    if (reqId !== metadataRequestIdRef.current) return;

    const matchingPlanKeys = activePlans
      .filter((p) => planContainsChapter(p.sequence, book, chapter))
      .map((p) => p.planKey);

    let completedPlanKeys = new Set<string>();
    if (matchingPlanKeys.length > 0) {
      const { data: planProgRows } = await supabase
        .from("plan_chapter_progress")
        .select("plan_key")
        .eq("user_id", userId)
        .in("plan_key", matchingPlanKeys)
        .eq("book", book)
        .eq("chapter", chapter);
      if (reqId !== metadataRequestIdRef.current) return;
      completedPlanKeys = new Set((planProgRows || []).map((r) => r.plan_key));
    }

    const isCompleted = resolveReaderCompletionStatus({
      hasLifetimeRead: Boolean(prog),
      matchingActivePlanKeys: matchingPlanKeys,
      completedActivePlanKeys: completedPlanKeys,
    });

    setCompletionState({
      completed: isCompleted,
      physical: Boolean(prog?.read_in_physical_bible),
    });
    setChapterInActivePlan(matchingPlanKeys.length > 0);

    const nextHighlights: Record<number, HighlightColor> = {};
    for (const row of highlightRows || []) {
      nextHighlights[row.verse] = row.color;
    }
    setHighlightsByVerse(nextHighlights);

    const { data: rawNotes } = await supabase
      .from("verse_notes")
      .select(
        "id, circle_id, user_id, book, chapter, verse_start, verse_end, content, visibility, target_circle_ids, created_at"
      )
      .eq("book", book)
      .eq("chapter", chapter)
      .order("created_at", { ascending: true });
    if (reqId !== metadataRequestIdRef.current) return;

    if (!rawNotes || rawNotes.length === 0) {
      setNotes([]);
      return;
    }

    const authorIds = Array.from(new Set(rawNotes.map((n) => n.user_id)));
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, display_name, avatar_url")
      .in("id", authorIds);
    if (reqId !== metadataRequestIdRef.current) return;

    const profileMap = new Map(
      (profiles || []).map((p) => [
        p.id,
        { displayName: p.display_name, avatarUrl: p.avatar_url ?? null },
      ])
    );

    setNotes(
      rawNotes.map((n) => ({
        ...n,
        visibility:
          n.visibility === "friends" ||
          n.visibility === "circles" ||
          n.visibility === "friends_and_circles"
            ? n.visibility
            : "private",
        target_circle_ids: Array.isArray(n.target_circle_ids)
          ? n.target_circle_ids
          : [],
        author_name: profileMap.get(n.user_id)?.displayName || "Fellow Reader",
        author_avatar_url: profileMap.get(n.user_id)?.avatarUrl ?? null,
      }))
    );
  }, [userId, book, chapter, resolveActivePlansForReader]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadChapterMetadata();
    });
    return () => {
      active = false;
    };
  }, [loadChapterMetadata]);

  function navigateTo(
    nextBook: string,
    nextChapter: number,
    targetVerse?: number
  ) {
    if (nextBook !== book || nextChapter !== chapter) {
      setChapterInActivePlan(false);
      setNotes([]);
      setHighlightsByVerse({});
      setFellowshipFilter({ kind: "all" });
      setFellowshipSheetOpen(false);
    }
    setBook(nextBook);
    setChapter(nextChapter);
    setSelectedVerseNumbers([]);
    setReflectTarget(null);
    if (targetVerse && targetVerse >= 1) {
      setFocusVerse(targetVerse);
    }
    const verseParam =
      targetVerse && targetVerse >= 1 ? `&verse=${targetVerse}` : "";
    router.replace(
      `/reader?book=${encodeURIComponent(nextBook)}&chapter=${nextChapter}${verseParam}`,
      { scroll: false }
    );
  }

  const toggleVerseSelection = useCallback((verseNum: number) => {
    setSelectedVerseNumbers((prev) =>
      prev.includes(verseNum)
        ? prev.filter((n) => n !== verseNum)
        : [...prev, verseNum].sort((a, b) => a - b)
    );
  }, []);

  const selectedVerses = useMemo(() => {
    if (selectedVerseNumbers.length === 0) return [];
    const set = new Set(selectedVerseNumbers);
    return verses.filter((v) => set.has(v.verse));
  }, [selectedVerseNumbers, verses]);

  const selectionRange = useMemo(
    () => getSelectionRange(selectedVerseNumbers),
    [selectedVerseNumbers]
  );

  const activeHighlightColor = useMemo<HighlightColor | null>(() => {
    if (selectedVerseNumbers.length === 0) return null;
    const first = highlightsByVerse[selectedVerseNumbers[0]];
    if (!first) return null;
    return selectedVerseNumbers.every((n) => highlightsByVerse[n] === first)
      ? first
      : null;
  }, [highlightsByVerse, selectedVerseNumbers]);

  const hasAnyHighlight = useMemo(
    () => selectedVerseNumbers.some((n) => Boolean(highlightsByVerse[n])),
    [highlightsByVerse, selectedVerseNumbers]
  );

  const matchingBookmark = useMemo(() => {
    if (!selectionRange) return null;
    return (
      bookmarks.find(
        (b) =>
          b.book === book &&
          b.chapter === chapter &&
          b.verse_start === selectionRange.start &&
          b.verse_end === selectionRange.end
      ) ?? null
    );
  }, [bookmarks, book, chapter, selectionRange]);

  const bookmarkedVerseSet = useMemo(() => {
    const set = new Set<number>();
    for (const bm of bookmarks) {
      if (bm.book === book && bm.chapter === chapter) {
        for (let v = bm.verse_start; v <= bm.verse_end; v++) {
          set.add(v);
        }
      }
    }
    return set;
  }, [bookmarks, book, chapter]);

  async function handleApplyHighlight(color: HighlightColor | null) {
    if (!userId || selectedVerseNumbers.length === 0) return;
    setSavingHighlight(true);
    const supabase = createClient();
    const targetNums = [...selectedVerseNumbers];

    try {
      if (color === null) {
        const { error } = await supabase
          .from("verse_highlights")
          .delete()
          .eq("user_id", userId)
          .eq("book", book)
          .eq("chapter", chapter)
          .in("verse", targetNums);

        if (!error) {
          setHighlightsByVerse((prev) => {
            const next = { ...prev };
            for (const n of targetNums) delete next[n];
            return next;
          });
          setSelectedVerseNumbers([]);
        }
      } else {
        const now = new Date().toISOString();
        const rows = targetNums.map((verseNum) => ({
          user_id: userId,
          book,
          chapter,
          verse: verseNum,
          color,
          updated_at: now,
        }));
        const { error } = await supabase
          .from("verse_highlights")
          .upsert(rows, { onConflict: "user_id,book,chapter,verse" });

        if (!error) {
          setHighlightsByVerse((prev) => {
            const next = { ...prev };
            for (const n of targetNums) next[n] = color;
            return next;
          });
          setSelectedVerseNumbers([]);
        }
      }
    } finally {
      setSavingHighlight(false);
    }
  }

  async function handleToggleBookmark() {
    if (!userId || !selectionRange) return;
    setSavingBookmark(true);
    const supabase = createClient();

    try {
      if (matchingBookmark) {
        const { error } = await supabase
          .from("verse_bookmarks")
          .delete()
          .eq("id", matchingBookmark.id);
        if (!error) {
          setBookmarks((prev) =>
            prev.filter((b) => b.id !== matchingBookmark.id)
          );
        }
      } else {
        const { data, error } = await supabase
          .from("verse_bookmarks")
          .upsert(
            {
              user_id: userId,
              book,
              chapter,
              verse_start: selectionRange.start,
              verse_end: selectionRange.end,
            },
            { onConflict: "user_id,book,chapter,verse_start,verse_end" }
          )
          .select("id, book, chapter, verse_start, verse_end, created_at")
          .single();

        if (!error && data) {
          setBookmarks((prev) => [
            data,
            ...prev.filter((b) => b.id !== data.id),
          ]);
        }
      }
    } finally {
      setSavingBookmark(false);
    }
  }

  async function handleDeleteBookmark(bookmarkId: string) {
    if (!userId) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("verse_bookmarks")
      .delete()
      .eq("id", bookmarkId);
    if (!error) {
      setBookmarks((prev) => prev.filter((b) => b.id !== bookmarkId));
    }
  }

  function handleOpenReflectForRange(start: number, end: number) {
    const passageVerses = verses.filter(
      (v) => v.verse >= start && v.verse <= end
    );
    const combinedText = passageVerses
      .map((v) => v.text.trim())
      .filter(Boolean)
      .join(" ");
    setReflectTarget({ start, end, verseText: combinedText });
    setSelectedVerseNumbers([]);
  }

  function handleOpenReflectFromSelection() {
    if (!selectionRange) return;
    handleOpenReflectForRange(selectionRange.start, selectionRange.end);
  }

  async function handleComplete(physicalBible: boolean) {
    if (!userId) {
      router.push("/login");
      return;
    }
    setSavingCompletion(true);
    const supabase = createClient();

    try {
      const activePlans = await resolveActivePlansForReader(supabase, userId);
      const matchingPlans = activePlans.filter((p) =>
        planContainsChapter(p.sequence, book, chapter)
      );
      const matchingPlanKeys = matchingPlans.map((p) => p.planKey);

      if (completionState.completed) {
        if (matchingPlanKeys.length > 0) {
          // Only unmark per-plan progress so lifetime Journey history is preserved
          const { error: delError } = await supabase
            .from("plan_chapter_progress")
            .delete()
            .eq("user_id", userId)
            .in("plan_key", matchingPlanKeys)
            .eq("book", book)
            .eq("chapter", chapter);
          if (delError) return;
        } else {
          const { error: delError } = await supabase
            .from("reading_progress")
            .delete()
            .eq("user_id", userId)
            .eq("book", book)
            .eq("chapter", chapter);
          if (delError) return;
        }
        setCompletionState({ completed: false, physical: false });
      } else {
        const nowIso = new Date().toISOString();
        const currentKey = chapterKey(book, chapter);

        // Snapshot existing progress before upserting so already-complete plans don't insert duplicate completions
        const priorByKey = new Map<string, Set<string>>();
        const earliestOtherByKey = new Map<string, string>();
        if (matchingPlans.length > 0) {
          const { data: priorRows } = await supabase
            .from("plan_chapter_progress")
            .select("plan_key, book, chapter, completed_at")
            .eq("user_id", userId)
            .in("plan_key", matchingPlanKeys);
          for (const row of priorRows || []) {
            let set = priorByKey.get(row.plan_key);
            if (!set) {
              set = new Set<string>();
              priorByKey.set(row.plan_key, set);
            }
            const rk = chapterKey(row.book, row.chapter);
            set.add(rk);
            if (rk !== currentKey && row.completed_at) {
              const prevEarliest = earliestOtherByKey.get(row.plan_key);
              if (!prevEarliest || row.completed_at < prevEarliest) {
                earliestOtherByKey.set(row.plan_key, row.completed_at);
              }
            }
          }
        }

        const [rpRes, pcpRes] = await Promise.all([
          supabase.from("reading_progress").upsert(
            {
              user_id: userId,
              book,
              chapter,
              read_in_physical_bible: physicalBible,
              completed_at: nowIso,
            },
            { onConflict: "user_id,book,chapter" }
          ),
          matchingPlanKeys.length > 0
            ? supabase.from("plan_chapter_progress").upsert(
                matchingPlanKeys.map((pk) => ({
                  user_id: userId,
                  plan_key: pk,
                  book,
                  chapter,
                  completed_at: nowIso,
                })),
                { onConflict: "user_id,plan_key,book,chapter" }
              )
            : Promise.resolve({ error: null }),
        ]);

        if (rpRes.error || pcpRes.error) return;

        // Record plan_completions only for matching active plans transitioning from incomplete -> 100%
        if (matchingPlans.length > 0) {
          const transitioningPlans = matchingPlans.filter((plan) => {
            const priorKeys = priorByKey.get(plan.planKey) ?? new Set<string>();
            const wasComplete = computePlanProgress(
              plan.sequence,
              priorKeys
            ).isComplete;
            if (wasComplete) return false;
            const nextKeys = new Set(priorKeys);
            nextKeys.add(currentKey);
            return computePlanProgress(plan.sequence, nextKeys).isComplete;
          });

          if (transitioningPlans.length > 0) {
            const { data: latestComps } = await supabase
              .from("plan_completions")
              .select("plan_key, completed_at")
              .eq("user_id", userId)
              .in(
                "plan_key",
                transitioningPlans.map((p) => p.planKey)
              )
              .order("completed_at", { ascending: false });

            const latestCompByKey = new Map<string, string>();
            for (const row of latestComps || []) {
              if (!latestCompByKey.has(row.plan_key)) {
                latestCompByKey.set(row.plan_key, row.completed_at);
              }
            }

            const completedInserts = transitioningPlans
              .filter((plan) =>
                shouldRecordPlanCompletion({
                  latestCompletionAt: latestCompByKey.get(plan.planKey),
                  earliestOtherChapterAt: earliestOtherByKey.get(plan.planKey),
                })
              )
              .map((plan) => ({
                user_id: userId,
                plan_key: plan.planKey,
                plan_title: plan.title,
                total_chapters: plan.sequence.length,
                completed_at: nowIso,
              }));

            if (completedInserts.length > 0) {
              await supabase.from("plan_completions").insert(completedInserts);
            }
          }
        }

        setCompletionState({ completed: true, physical: physicalBible });
      }
    } finally {
      setSavingCompletion(false);
    }
  }

  const currentBookMeta =
    BIBLE_BOOKS.find((b) => b.name === book) || BIBLE_BOOKS[0];
  const bookIndex = BIBLE_BOOKS.findIndex((b) => b.name === book);

  function goPrevChapter() {
    if (chapter > 1) {
      navigateTo(book, chapter - 1);
    } else if (bookIndex > 0) {
      const prevBook = BIBLE_BOOKS[bookIndex - 1];
      navigateTo(prevBook.name, prevBook.chapters);
    }
  }

  function goNextChapter() {
    if (chapter < currentBookMeta.chapters) {
      navigateTo(book, chapter + 1);
    } else if (bookIndex < BIBLE_BOOKS.length - 1) {
      const nextBook = BIBLE_BOOKS[bookIndex + 1];
      navigateTo(nextBook.name, 1);
    }
  }

  // Follow along when Audio Bible auto-advances or skips chapters
  const navigateToRef = useRef(navigateTo);
  useEffect(() => {
    navigateToRef.current = navigateTo;
  });

  useEffect(() => {
    const onAudioChapterChange = (event: Event) => {
      const detail = (
        event as CustomEvent<{ book?: string; chapter?: number }>
      ).detail;
      if (detail?.book && typeof detail.chapter === "number") {
        navigateToRef.current(detail.book, detail.chapter);
      }
    };
    window.addEventListener(AUDIO_CHAPTER_CHANGE_EVENT, onAudioChapterChange);
    return () => {
      window.removeEventListener(
        AUDIO_CHAPTER_CHANGE_EVENT,
        onAudioChapterChange
      );
    };
  }, []);

  function handleListenClick() {
    if (isCurrentChapterAudio) {
      void toggleAudioPlayPause();
    } else {
      void playAudioChapter({ book, chapter, translation });
    }
  }

  const circleNameById = useMemo(
    () => new Map(circles.map((c) => [c.id, c.name])),
    [circles]
  );

  const { ownNotes, fellowshipNotes } = useMemo(
    () => partitionChapterNotes(notes, userId),
    [notes, userId]
  );

  const visibleFellowshipNotes = useMemo(
    () =>
      showFellowshipMargins
        ? filterFellowshipNotes(fellowshipNotes, fellowshipFilter)
        : [],
    [fellowshipNotes, fellowshipFilter, showFellowshipMargins]
  );

  const notesForSegmentation = useMemo(
    () => [...ownNotes, ...visibleFellowshipNotes],
    [ownNotes, visibleFellowshipNotes]
  );

  const verseSegments = useMemo(
    () => buildVerseSegments(verses, notesForSegmentation),
    [verses, notesForSegmentation]
  );

  const headerFellowshipAuthors = useMemo(
    () =>
      getUniqueAuthors(
        fellowshipFilter.kind === "all"
          ? fellowshipNotes
          : filterFellowshipNotes(fellowshipNotes, fellowshipFilter),
        3
      ),
    [fellowshipNotes, fellowshipFilter]
  );

  const activeFilterLabel = useMemo(() => {
    if (fellowshipFilter.kind === "all") return null;
    if (fellowshipFilter.kind === "friends") return "Friends";
    return circleNameById.get(fellowshipFilter.circleId) || "Circle";
  }, [fellowshipFilter, circleNameById]);

  const filteredFellowshipCount = useMemo(
    () => filterFellowshipNotes(fellowshipNotes, fellowshipFilter).length,
    [fellowshipNotes, fellowshipFilter]
  );

  return (
    <main
      className={`flex-1 max-w-xl w-full mx-auto px-4 pt-3 space-y-4 ${
        audioTrack ? "pb-64" : "pb-36"
      }`}
    >
      {/* Top Reader Utility Bar: Translation, Bookmarks, Audio + Theme/Settings */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {/* Translation Selector Pill */}
          <button
            type="button"
            onClick={() => setOpenSelector("translation")}
            aria-label="Select Bible Translation"
            aria-haspopup="dialog"
            aria-expanded={openSelector === "translation"}
            className="h-8 inline-flex items-center gap-1 bg-white border border-[#E6E1D6] hover:bg-[#F4F1EA] rounded-full px-2.5 text-xs font-semibold text-[#4A6B5D] shadow-2xs transition-colors shrink-0 whitespace-nowrap cursor-pointer"
          >
            <span>
              {BIBLE_TRANSLATIONS.find((t) => t.id === translation)
                ?.shortLabel || translation}
            </span>
            <ChevronDown className="w-3.5 h-3.5 shrink-0" />
          </button>

          {/* Reader Font Button */}
          <button
            type="button"
            onClick={() => setOpenSelector("font")}
            aria-label="Change Reading Font"
            title="Change Reading Font"
            aria-haspopup="dialog"
            aria-expanded={openSelector === "font"}
            className={`w-8 h-8 rounded-full border flex items-center justify-center text-[11px] font-semibold shadow-2xs transition-colors shrink-0 cursor-pointer ${
              openSelector === "font"
                ? "bg-[#EBF1EE] border-[#CFE0D6] text-[#4A6B5D]"
                : "bg-white border-[#E6E1D6] hover:bg-[#F4F1EA] text-[#4A6B5D]"
            }`}
          >
            Aa
          </button>

          {/* Quick Bookmarks Sheet Trigger */}
          <button
            type="button"
            onClick={() => setBookmarksOpen(true)}
            aria-label="Open Bookmarks"
            aria-haspopup="dialog"
            aria-expanded={bookmarksOpen}
            className={`h-8 inline-flex items-center justify-center gap-1.5 bg-white border border-[#E6E1D6] hover:bg-[#F4F1EA] rounded-full text-xs font-semibold text-[#4A6B5D] shadow-2xs transition-colors shrink-0 cursor-pointer ${
              bookmarks.length > 0 ? "px-2.5" : "w-8"
            }`}
          >
            <Bookmark className="w-3.5 h-3.5 shrink-0" />
            {bookmarks.length > 0 && (
              <span className="text-[11px]">{bookmarks.length}</span>
            )}
          </button>

          {/* Audio Bible Play Trigger */}
          <button
            type="button"
            onClick={handleListenClick}
            aria-label={
              isCurrentChapterAudio && audioIsPlaying
                ? `Pause audio for ${book} ${chapter}`
                : `Listen to ${book} ${chapter}`
            }
            title={
              isCurrentChapterAudio && audioIsPlaying
                ? "Pause Audio Bible"
                : `Listen to Audio Bible (${
                    getTranslationMeta(translation).hasAudio
                      ? translation
                      : "BSB"
                  })`
            }
            className={`h-8 inline-flex items-center justify-center gap-1.5 rounded-full w-8 sm:w-auto sm:px-3 text-xs font-semibold shadow-2xs transition-colors shrink-0 whitespace-nowrap cursor-pointer ${
              isCurrentChapterAudio && audioIsPlaying
                ? "bg-[#4A6B5D] text-white hover:bg-[#3D5A4E]"
                : "bg-white border border-[#E6E1D6] hover:bg-[#F4F1EA] text-[#4A6B5D]"
            }`}
          >
            {isCurrentChapterAudio && audioIsLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : isCurrentChapterAudio && audioIsPlaying ? (
              <Pause className="w-3.5 h-3.5 fill-current shrink-0" />
            ) : (
              <Headphones className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="hidden sm:inline">
              {isCurrentChapterAudio && audioIsPlaying ? "Listening" : "Listen"}
            </span>
          </button>
        </div>

        <ThemeSettingsCluster />
      </div>

      {/* Centered Chapter Navigation Capsule */}
      <div className="flex justify-center">
        <div className="inline-flex items-center gap-1 max-w-full bg-white border border-[#E6E1D6] rounded-full p-1 shadow-2xs">
          <button
            type="button"
            onClick={goPrevChapter}
            title="Previous Chapter"
            aria-label="Previous Chapter"
            className="w-8 h-8 rounded-full bg-[#F4F1EA] hover:bg-[#EAE5DA] text-[#1F2937] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setOpenSelector("book")}
            aria-label="Select Book"
            aria-haspopup="dialog"
            aria-expanded={openSelector === "book"}
            className="min-w-0 px-2.5 py-1.5 rounded-full hover:bg-[#F4F1EA] text-xs font-semibold text-[#1F2937] inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <span className="truncate">{book}</span>
            <ChevronDown className="w-3 h-3 opacity-60 shrink-0" />
          </button>

          <span className="text-[#E6E1D6] shrink-0" aria-hidden="true">
            ·
          </span>

          <button
            type="button"
            onClick={() => setOpenSelector("chapter")}
            aria-label="Select Chapter"
            aria-haspopup="dialog"
            aria-expanded={openSelector === "chapter"}
            className="px-2.5 py-1.5 rounded-full hover:bg-[#F4F1EA] text-xs font-semibold text-[#4A6B5D] inline-flex items-center gap-1 transition-colors shrink-0 whitespace-nowrap cursor-pointer"
          >
            <span>Ch. {chapter}</span>
            <ChevronDown className="w-3 h-3 opacity-70 shrink-0" />
          </button>

          <button
            type="button"
            onClick={goNextChapter}
            title="Next Chapter"
            aria-label="Next Chapter"
            className="w-8 h-8 rounded-full bg-[#F4F1EA] hover:bg-[#EAE5DA] text-[#1F2937] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Chapter Title Banner */}
      <div className="text-center space-y-2">
        <h1 className="font-editorial text-3xl font-medium text-[#1F2937] tracking-tight">
          {book} {chapter}
        </h1>

        {/* "Borrowed Bible" Chapter Fellowship Pill + Visual Toggle Switch */}
        {fellowshipNotes.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => setFellowshipSheetOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={fellowshipSheetOpen}
              className={`inline-flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-full border text-xs font-medium shadow-2xs transition-all cursor-pointer ${
                showFellowshipMargins
                  ? "bg-[#FBF6EE] dark:bg-[#282118] border-[#E3CFAF] dark:border-[#5C462D] text-[#9A6533] dark:text-[#D49B63] hover:bg-[#F6ECDC] dark:hover:bg-[#31281D]"
                  : "bg-[#F4F1EA] border-dashed border-[#D6D1C6] dark:border-[#3F3E39] text-[#6B7280] opacity-70 hover:opacity-100"
              }`}
            >
              {headerFellowshipAuthors.authors.length > 0 && (
                <span
                  className={`inline-flex items-center -space-x-1.5 transition-opacity ${
                    showFellowshipMargins ? "" : "grayscale opacity-60"
                  }`}
                >
                  {headerFellowshipAuthors.authors.map((author) => (
                    <Avatar
                      key={author.userId}
                      name={author.name}
                      avatarUrl={author.avatarUrl}
                      sizePx={18}
                      className="text-[8.5px] ring-1 ring-[#FAF9F6] dark:ring-[#1C1C1A]"
                    />
                  ))}
                </span>
              )}
              <span>
                {filteredFellowshipCount} fellowship{" "}
                {filteredFellowshipCount === 1 ? "note" : "notes"}
                {activeFilterLabel ? ` · ${activeFilterLabel}` : ""}
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={showFellowshipMargins}
              onClick={handleToggleFellowshipMargins}
              title={
                showFellowshipMargins
                  ? "Turn off fellowship notes on verses"
                  : "Turn on fellowship notes on verses"
              }
              className="inline-flex items-center gap-2 pl-2.5 pr-1.5 py-1 rounded-full bg-white border border-[#E6E1D6] hover:bg-[#F4F1EA] text-[11px] font-medium text-[#6B7280] hover:text-[#1F2937] shadow-2xs transition-colors cursor-pointer"
            >
              <span>Show notes</span>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                  showFellowshipMargins
                    ? "bg-[#B47B44] dark:bg-[#D49B63]"
                    : "bg-[#D6D1C6] dark:bg-[#3F3E39]"
                }`}
              >
                <span
                  className={`inline-block h-3 w-3 rounded-full bg-white dark:bg-[#FAF9F6] shadow-xs transition-transform ${
                    showFellowshipMargins ? "translate-x-3.5" : "translate-x-0.5"
                  }`}
                />
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Single-Column Scripture Reader */}
      <article className="bg-white border border-[#E6E1D6] rounded-2xl p-6 sm:p-8 shadow-2xs">
        {loadingText ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-[#6B7280]">
            <Loader2 className="w-5 h-5 animate-spin text-[#4A6B5D]" />
            <span>
              Loading {book} {chapter}...
            </span>
          </div>
        ) : textError ? (
          <div className="p-6 rounded-2xl bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] text-center space-y-3">
            <p className="font-editorial text-base font-medium text-[#1F2937] dark:text-[#F3F2EE]">
              {getTranslationMeta(translation).shortLabel} is temporarily unavailable
            </p>
            <p className="text-xs text-[#6B7280] dark:text-[#A1A19A] max-w-sm mx-auto leading-relaxed">
              {textError}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRetryNonce((n) => n + 1)}
                className="px-3.5 py-2 rounded-xl bg-[#4A6B5D] hover:bg-[#3D5A4E] dark:bg-[#63826A] dark:hover:bg-[#7C9A82] text-white text-xs font-medium transition-colors cursor-pointer"
              >
                Retry
              </button>
              {translation !== "KJV" && (
                <button
                  type="button"
                  onClick={() => {
                    setTranslation("KJV");
                    try {
                      localStorage.setItem(TRANSLATION_STORAGE_KEY, "KJV");
                    } catch {
                      // Ignore storage write errors
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#F4F1EA] dark:bg-[#262623] hover:bg-[#EAE5DA] dark:hover:bg-[#30302C] border border-[#E6E1D6] dark:border-[#34342F] text-xs font-medium text-[#1F2937] dark:text-[#F3F2EE] transition-colors cursor-pointer"
                >
                  Read in KJV
                </button>
              )}
            </div>
          </div>
        ) : (
          <div
            style={{
              fontSize: `${Math.round(17.5 * readerTextScale * 10) / 10}px`,
              lineHeight: getReaderLineSpacingOption(readerLineSpacing)
                .lineHeight,
              fontFamily: getReaderFontOption(readerFont).fontFamily,
            }}
            className="space-y-3 text-[#1F2937]"
          >
            {verseSegments.map((segment) => {
              if (segment.kind === "single") {
                const v = segment.verse;
                const ownSingleNotes = ownNotes.filter(
                  (n) => n.verse_start === v.verse && n.verse_end === v.verse
                );
                const fellowshipSingleNotes = visibleFellowshipNotes.filter(
                  (n) => n.verse_start === v.verse && n.verse_end === v.verse
                );
                const hasOwnNotes = ownSingleNotes.length > 0;
                const hasFellowshipNotes = fellowshipSingleNotes.length > 0;
                const isSelected = selectedVerseNumbers.includes(v.verse);
                const highlightSpec = getHighlightSpec(
                  highlightsByVerse[v.verse]
                );
                const isVerseBookmarked = bookmarkedVerseSet.has(v.verse);
                const isFocused = focusVerse === v.verse;

                const borderClass = hasOwnNotes
                  ? "border-l-2 border-[#4A6B5D] dark:border-[#7C9A82]"
                  : hasFellowshipNotes
                    ? "border-l-2 border-[#B47B44] dark:border-[#D49B63]"
                    : "";

                const bgClass = highlightSpec
                  ? highlightSpec.verseBgClass
                  : hasOwnNotes
                    ? "bg-[#EBF1EE]/70 hover:bg-[#EBF1EE]"
                    : hasFellowshipNotes
                      ? "bg-[#FBF6EE]/65 dark:bg-[#241E17]/75 hover:bg-[#FBF6EE] dark:hover:bg-[#2A231B]"
                      : "hover:bg-[#FAF9F6]";

                return (
                  <div
                    key={v.verse}
                    data-verse={v.verse}
                    onClick={() => toggleVerseSelection(v.verse)}
                    className={`group rounded-xl px-3 py-1.5 -mx-3 transition-colors cursor-pointer ${bgClass} ${borderClass} ${
                      isFocused
                        ? "ring-2 ring-[#4A6B5D]/50 dark:ring-[#7C9A82]/60"
                        : ""
                    }`}
                  >
                    <sup className="text-[11px] font-sans font-semibold text-[#4A6B5D] mr-2 select-none">
                      {v.verse}
                    </sup>
                    <span
                      className={
                        isSelected
                          ? "underline decoration-dotted decoration-2 underline-offset-4 decoration-[#4A6B5D] dark:decoration-[#7C9A82]"
                          : undefined
                      }
                    >
                      {v.text}
                    </span>
                    {isVerseBookmarked && (
                      <Bookmark
                        aria-label="Bookmarked verse"
                        className="inline-block w-3 h-3 ml-1.5 text-[#B47B44] dark:text-[#D49B63] fill-current align-middle"
                      />
                    )}
                    {hasOwnNotes && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenReflectForRange(v.verse, v.verse);
                        }}
                        aria-label={`View your ${ownSingleNotes.length} reflection${ownSingleNotes.length === 1 ? "" : "s"} on verse ${v.verse}`}
                        className="inline-flex items-center gap-1 ml-2 px-2 py-0.5 rounded-full bg-[#EBF1EE] text-[#4A6B5D] font-sans text-[10.5px] font-semibold align-middle hover:opacity-80 cursor-pointer"
                      >
                        <MessageSquare className="w-2.5 h-2.5" />
                        {ownSingleNotes.length}
                      </button>
                    )}
                    {hasFellowshipNotes && (
                      <FellowshipAvatarPill
                        notes={fellowshipSingleNotes}
                        ariaLabel={`View ${fellowshipSingleNotes.length} fellowship reflection${fellowshipSingleNotes.length === 1 ? "" : "s"} on verse ${v.verse}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenReflectForRange(v.verse, v.verse);
                        }}
                      />
                    )}
                  </div>
                );
              }

              const ownRangeNotes = segment.rangeNotes.filter(
                (n) => !isFellowshipNote(n, userId)
              );
              const fellowshipRangeNotes = segment.rangeNotes.filter((n) =>
                isFellowshipNote(n, userId)
              );
              const hasOwnRange = ownRangeNotes.length > 0;
              const hasFellowshipRange = fellowshipRangeNotes.length > 0;

              return (
                <div
                  key={`range-${segment.start}-${segment.end}`}
                  className={`rounded-xl px-3 py-1.5 -mx-3 transition-colors space-y-2 ${
                    hasOwnRange
                      ? "bg-[#EBF1EE]/70 hover:bg-[#EBF1EE] border-l-2 border-[#4A6B5D]"
                      : "bg-[#FBF6EE]/65 dark:bg-[#241E17]/75 hover:bg-[#FBF6EE] dark:hover:bg-[#2A231B] border-l-2 border-[#B47B44] dark:border-[#D49B63]"
                  }`}
                >
                  {segment.verses.map((v, idx) => {
                    const ownSingleNotes = ownNotes.filter(
                      (n) => n.verse_start === v.verse && n.verse_end === v.verse
                    );
                    const fellowshipSingleNotes = visibleFellowshipNotes.filter(
                      (n) => n.verse_start === v.verse && n.verse_end === v.verse
                    );
                    const isLastInRange = idx === segment.verses.length - 1;
                    const isSelected = selectedVerseNumbers.includes(v.verse);
                    const highlightSpec = getHighlightSpec(
                      highlightsByVerse[v.verse]
                    );
                    const isVerseBookmarked = bookmarkedVerseSet.has(v.verse);
                    const isFocused = focusVerse === v.verse;

                    return (
                      <div
                        key={v.verse}
                        data-verse={v.verse}
                        onClick={() => toggleVerseSelection(v.verse)}
                        className={`cursor-pointer rounded-lg px-1.5 py-0.5 -mx-1.5 transition-colors ${
                          highlightSpec ? highlightSpec.verseBgClass : ""
                        } ${
                          isFocused
                            ? "ring-2 ring-[#4A6B5D]/50 dark:ring-[#7C9A82]/60"
                            : ""
                        }`}
                      >
                        <sup className="text-[11px] font-sans font-semibold text-[#4A6B5D] mr-2 select-none">
                          {v.verse}
                        </sup>
                        <span
                          className={
                            isSelected
                              ? "underline decoration-dotted decoration-2 underline-offset-4 decoration-[#4A6B5D] dark:decoration-[#7C9A82]"
                              : undefined
                          }
                        >
                          {v.text}
                        </span>
                        {isVerseBookmarked && (
                          <Bookmark
                            aria-label="Bookmarked verse"
                            className="inline-block w-3 h-3 ml-1.5 text-[#B47B44] dark:text-[#D49B63] fill-current align-middle"
                          />
                        )}
                        {ownSingleNotes.length > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenReflectForRange(v.verse, v.verse);
                            }}
                            aria-label={`View your ${ownSingleNotes.length} reflection${ownSingleNotes.length === 1 ? "" : "s"} on verse ${v.verse}`}
                            className="inline-flex items-center gap-1 ml-2 px-2 py-0.5 rounded-full bg-[#EBF1EE] text-[#4A6B5D] font-sans text-[10.5px] font-semibold align-middle hover:opacity-80 cursor-pointer"
                          >
                            <MessageSquare className="w-2.5 h-2.5" />
                            {ownSingleNotes.length}
                          </button>
                        )}
                        {fellowshipSingleNotes.length > 0 && (
                          <FellowshipAvatarPill
                            notes={fellowshipSingleNotes}
                            ariaLabel={`View ${fellowshipSingleNotes.length} fellowship reflection${fellowshipSingleNotes.length === 1 ? "" : "s"} on verse ${v.verse}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenReflectForRange(v.verse, v.verse);
                            }}
                          />
                        )}
                        {isLastInRange && hasOwnRange && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenReflectForRange(
                                segment.start,
                                segment.end
                              );
                            }}
                            aria-label={`View your ${ownRangeNotes.length} reflection${ownRangeNotes.length === 1 ? "" : "s"} on verses ${segment.start} to ${segment.end}`}
                            className="inline-flex items-center gap-1 ml-2 px-2 py-0.5 rounded-full bg-[#EBF1EE] text-[#4A6B5D] font-sans text-[10.5px] font-semibold align-middle hover:opacity-80 cursor-pointer"
                          >
                            <MessageSquare className="w-2.5 h-2.5" />
                            {ownRangeNotes.length}
                          </button>
                        )}
                        {isLastInRange && hasFellowshipRange && (
                          <FellowshipAvatarPill
                            notes={fellowshipRangeNotes}
                            ariaLabel={`View ${fellowshipRangeNotes.length} fellowship reflection${fellowshipRangeNotes.length === 1 ? "" : "s"} on verses ${segment.start} to ${segment.end}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenReflectForRange(
                                segment.start,
                                segment.end
                              );
                            }}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
            {/* Quiet Scripture Attribution Footer */}
            {verses.length > 0 && (
              <footer className="pt-5 mt-5 border-t border-[#E6E1D6]/70 flex flex-wrap items-center justify-between gap-2 font-sans text-[11px] text-[#6B7280]">
                <span>{getTranslationMeta(servedTranslationId).attributionText}</span>
                <a
                  href={getTranslationMeta(servedTranslationId).sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#4A6B5D] hover:underline shrink-0"
                >
                  Source &amp; License
                </a>
              </footer>
            )}
          </div>
        )}
      </article>

      {/* YouVersion-style Bottom Action Tray when verses are selected */}
      {selectedVerses.length > 0 ? (
        <VerseActionTray
          book={book}
          chapter={chapter}
          translationId={servedTranslationId}
          selectedVerses={selectedVerses}
          isSignedIn={Boolean(userId)}
          activeHighlightColor={activeHighlightColor}
          hasAnyHighlight={hasAnyHighlight}
          isBookmarked={Boolean(matchingBookmark)}
          savingHighlight={savingHighlight}
          savingBookmark={savingBookmark}
          onHighlight={handleApplyHighlight}
          onToggleBookmark={handleToggleBookmark}
          onOpenReflect={handleOpenReflectFromSelection}
          onClearSelection={() => setSelectedVerseNumbers([])}
        />
      ) : chapterInActivePlan ? (
        /* Centered Floating Bottom Bar (Mark Read in Plan) */
        <div
          className={`fixed inset-x-0 z-20 px-4 flex justify-center pointer-events-none transition-all ${
            audioTrack ? "bottom-[14.25rem]" : "bottom-20"
          }`}
        >
          <div className="pointer-events-auto inline-flex items-center gap-2 bg-[#FAF9F6]/95 backdrop-blur-md border border-[#E6E1D6] rounded-full p-1.5 shadow-lg">
            <button
              type="button"
              disabled={savingCompletion}
              onClick={() => handleComplete(false)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                completionState.completed
                  ? "bg-[#4A6B5D] text-white"
                  : "bg-white hover:bg-[#F4F1EA] text-[#1F2937]"
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {completionState.completed
                  ? "Read in Plan"
                  : "Mark Read in Plan"}
              </span>
            </button>
          </div>
        </div>
      ) : null}

      {/* Custom Dark-Mode Selector Drawer for Book / Chapter / Version / Appearance */}
      <ReaderSelectorSheet
        openSelector={openSelector}
        book={book}
        chapter={chapter}
        totalChapters={currentBookMeta.chapters}
        translation={translation}
        readerFont={readerFont}
        readerTextScale={readerTextScale}
        readerLineSpacing={readerLineSpacing}
        onSelectBook={(nextBook) => navigateTo(nextBook, 1)}
        onSelectChapter={(nextChapter) => navigateTo(book, nextChapter)}
        onSelectTranslation={handleTranslationChange}
        onSelectFont={(nextFont) => {
          setReaderFont(nextFont);
          try {
            localStorage.setItem(READER_FONT_STORAGE_KEY, nextFont);
          } catch {
            // Ignore storage write errors
          }
        }}
        onSelectTextScale={(nextScale) => {
          const clamped = clampReaderTextScale(nextScale);
          setReaderTextScale(clamped);
          try {
            localStorage.setItem(
              READER_TEXT_SCALE_STORAGE_KEY,
              String(clamped)
            );
          } catch {
            // Ignore storage write errors
          }
        }}
        onSelectLineSpacing={(nextSpacing) => {
          setReaderLineSpacing(nextSpacing);
          try {
            localStorage.setItem(READER_LINE_SPACING_STORAGE_KEY, nextSpacing);
          } catch {
            // Ignore storage write errors
          }
        }}
        onClose={closeSelector}
      />

      {/* Saved Bookmarks Quick Sheet */}
      <ReaderBookmarksSheet
        open={bookmarksOpen}
        isSignedIn={Boolean(userId)}
        bookmarks={bookmarks}
        onSelectBookmark={(bm) => {
          setBookmarksOpen(false);
          navigateTo(bm.book, bm.chapter, bm.verse_start);
        }}
        onDeleteBookmark={handleDeleteBookmark}
        onClose={() => setBookmarksOpen(false)}
      />

      {/* "Borrowed Bible" Chapter Fellowship Sheet */}
      {fellowshipSheetOpen && (
        <ChapterFellowshipSheet
          book={book}
          chapter={chapter}
          fellowshipNotes={fellowshipNotes}
          circles={circles}
          filter={fellowshipFilter}
          onFilterChange={setFellowshipFilter}
          showMargins={showFellowshipMargins}
          onToggleMargins={handleToggleFellowshipMargins}
          onSelectNote={(note) => {
            setFellowshipSheetOpen(false);
            setFocusVerse(note.verse_start);
            handleOpenReflectForRange(note.verse_start, note.verse_end);
          }}
          onClose={() => setFellowshipSheetOpen(false)}
        />
      )}

      {/* Verse-Anchored Reflections Drawer */}
      {reflectTarget && (
        <VerseNotesDrawer
          book={book}
          chapter={chapter}
          verse={reflectTarget.start}
          initialVerseEnd={reflectTarget.end}
          maxVerse={verses[verses.length - 1]?.verse || reflectTarget.end}
          verseText={reflectTarget.verseText}
          getVerseRangeText={(start, end) =>
            verses
              .filter((v) => v.verse >= start && v.verse <= end)
              .map((v) => v.text)
              .join(" ")
          }
          circles={circles}
          activeCircleId={activeCircleId}
          currentUserId={userId}
          notes={notes}
          onClose={() => setReflectTarget(null)}
          onNoteChanged={loadChapterMetadata}
        />
      )}
    </main>
  );
}

export default function ReaderPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#1F2937] pb-20 sm:pb-12">
      <Navbar variant="inner" />
      <Suspense
        fallback={
          <div className="flex-1 flex items-center justify-center text-sm text-[#596579]">
            <Loader2 className="w-4 h-4 animate-spin mr-2" />
            Opening Bible Reader...
          </div>
        }
      >
        <ReaderContent />
      </Suspense>
    </div>
  );
}
