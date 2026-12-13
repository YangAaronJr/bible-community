"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import Navbar from "@/components/ui/Navbar";
import QuietPageHeader from "@/components/ui/QuietPageHeader";
import WaystoneTrail from "@/components/journey/WaystoneTrail";
import JourneyNotesView from "@/components/journey/JourneyNotesView";
import JourneySavedView from "@/components/journey/JourneySavedView";
import type { PrivateVerseNote } from "@/components/journey/ChapterNotesInline";
import type { SavedBookmarkRow } from "@/components/reader/ReaderBookmarksSheet";
import {
  groupConsecutiveHighlights,
  type RawHighlightRow,
} from "@/lib/bible/verse-actions";
import {
  READING_PLAN_PRESETS,
  chapterKey,
  getNextUnreadChapters,
  getScheduleSequence,
  isPresetPlanId,
  isRestDay,
  resolveTrackSequence,
  type CustomScheduleSlot,
} from "@/lib/plans/reading-plans";
import {
  computePlanProgress,
  groupPlanProgressByKey,
  makePlanKey,
  planContainsChapter,
  resolveReaderCompletionStatus,
  shouldRecordPlanCompletion,
} from "@/lib/plans/plan-lifecycle";
import { safeGetStorageItem } from "@/lib/storage/safe-storage";
import { createClient } from "@/lib/supabase/client";

interface ProgressRow {
  book: string;
  chapter: number;
}

interface ActiveScheduleRow {
  id: string;
  title: string;
  rest_days: number[] | null;
  schedule_items: unknown;
}

type JourneyTab = "trail" | "notes" | "saved";

export default function JourneyPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<JourneyTab>(() => {
    if (typeof window === "undefined") return "trail";
    const tab = new URLSearchParams(window.location.search).get("tab");
    return tab === "notes" || tab === "saved" ? tab : "trail";
  });
  const [progress, setProgress] = useState<ProgressRow[]>([]);
  const [userNotes, setUserNotes] = useState<PrivateVerseNote[]>([]);
  const [userBookmarks, setUserBookmarks] = useState<SavedBookmarkRow[]>([]);
  const [userHighlights, setUserHighlights] = useState<RawHighlightRow[]>([]);
  const [activeSchedule, setActiveSchedule] = useState<ActiveScheduleRow | null>(
    null
  );
  const [selectedPresetId, setSelectedPresetId] = useState<string>("nt-90");
  const [planResting, setPlanResting] = useState(false);
  const [planProgressByKey, setPlanProgressByKey] = useState<
    Map<string, Set<string>>
  >(() => new Map());
  const [savingChapterKey, setSavingChapterKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function loadJourney() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!active) return;

      if (!user) {
        router.replace("/login");
        return;
      }

      setUserId(user.id);

      const savedPlan = safeGetStorageItem("selected_reading_plan");
      if (savedPlan === "nt-90" || savedPlan === "gospels-psalms") {
        setSelectedPresetId(savedPlan);
      }

      const [
        { data: rows },
        { data: notes },
        { data: sched },
        { data: profileRow },
        { data: bookmarkRows },
        { data: highlightRows },
        { data: planProgRows },
      ] = await Promise.all([
          supabase
            .from("reading_progress")
            .select("book, chapter")
            .eq("user_id", user.id),
          supabase
            .from("verse_notes")
            .select(
              "id, book, chapter, verse_start, verse_end, content, created_at"
            )
            .eq("user_id", user.id)
            .order("verse_start", { ascending: true })
            .order("created_at", { ascending: false }),
          supabase
            .from("custom_schedules")
            .select("id, title, rest_days, schedule_items")
            .eq("user_id", user.id)
            .eq("is_active", true)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
          supabase
            .from("profiles")
            .select("active_plan_id, plan_resting")
            .eq("id", user.id)
            .maybeSingle(),
          supabase
            .from("verse_bookmarks")
            .select("id, book, chapter, verse_start, verse_end, created_at")
            .eq("user_id", user.id)
            .order("created_at", { ascending: false }),
          supabase
            .from("verse_highlights")
            .select("id, book, chapter, verse, color, created_at, updated_at")
            .eq("user_id", user.id)
            .order("updated_at", { ascending: false }),
          supabase
            .from("plan_chapter_progress")
            .select("plan_key, book, chapter")
            .eq("user_id", user.id),
        ]);

      if (!active) return;

      if (isPresetPlanId(profileRow?.active_plan_id)) {
        setSelectedPresetId(profileRow.active_plan_id);
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem(
              "selected_reading_plan",
              profileRow.active_plan_id
            );
          } catch {
            // Ignore storage write errors
          }
        }
      }

      setProgress(rows || []);
      setUserNotes(notes || []);
      setUserBookmarks(bookmarkRows || []);
      setUserHighlights(highlightRows || []);
      setActiveSchedule(sched ?? null);
      setPlanResting(Boolean(profileRow?.plan_resting));
      setPlanProgressByKey(groupPlanProgressByKey(planProgRows || []));
      setLoading(false);
    }

    loadJourney();
    return () => {
      active = false;
    };
  }, [router]);

  const completedByBook = useMemo(() => {
    const map = new Map<string, Set<number>>();
    for (const row of progress) {
      if (!map.has(row.book)) {
        map.set(row.book, new Set());
      }
      map.get(row.book)!.add(row.chapter);
    }
    return map;
  }, [progress]);

  const activePlanInfo = useMemo(() => {
    if (planResting) return null;
    if (activeSchedule) {
      const slots = Array.isArray(activeSchedule.schedule_items)
        ? (activeSchedule.schedule_items as CustomScheduleSlot[])
        : [];
      return {
        planKey: makePlanKey("custom", activeSchedule.id),
        title: activeSchedule.title || "Custom Plan",
        sequence: getScheduleSequence(slots),
      };
    }
    const preset =
      READING_PLAN_PRESETS.find((p) => p.id === selectedPresetId) ||
      READING_PLAN_PRESETS[0];
    return {
      planKey: makePlanKey("preset", preset.id),
      title: preset.title,
      sequence: preset.sequence,
    };
  }, [activeSchedule, planResting, selectedPresetId]);

  const isChapterReadForToggle = useCallback(
    (book: string, chapter: number): boolean => {
      const key = chapterKey(book, chapter);
      const hasLifetimeRead = Boolean(completedByBook.get(book)?.has(chapter));
      if (
        activePlanInfo &&
        planContainsChapter(activePlanInfo.sequence, book, chapter)
      ) {
        const completedSet =
          planProgressByKey.get(activePlanInfo.planKey) ?? new Set<string>();
        return resolveReaderCompletionStatus({
          hasLifetimeRead,
          matchingActivePlanKeys: [activePlanInfo.planKey],
          completedActivePlanKeys: completedSet.has(key)
            ? new Set([activePlanInfo.planKey])
            : new Set(),
        });
      }
      return hasLifetimeRead;
    },
    [activePlanInfo, completedByBook, planProgressByKey]
  );

  const handleToggleChapterRead = useCallback(
    async (book: string, chapter: number) => {
      if (!userId) return;
      const key = chapterKey(book, chapter);
      if (savingChapterKey === key) return;

      const chapterInActivePlan = Boolean(
        activePlanInfo &&
          planContainsChapter(activePlanInfo.sequence, book, chapter)
      );
      const currentlyRead = isChapterReadForToggle(book, chapter);
      setSavingChapterKey(key);

      try {
        const supabase = createClient();
        if (currentlyRead) {
          if (chapterInActivePlan && activePlanInfo) {
            // Only unmark per-plan progress so lifetime Journey history is preserved
            const { error: pcpError } = await supabase
              .from("plan_chapter_progress")
              .delete()
              .eq("user_id", userId)
              .eq("plan_key", activePlanInfo.planKey)
              .eq("book", book)
              .eq("chapter", chapter);

            if (!pcpError) {
              const targetKey = activePlanInfo.planKey;
              setPlanProgressByKey((prev) => {
                const next = new Map(prev);
                const cur = next.get(targetKey);
                if (cur) {
                  const copy = new Set(cur);
                  copy.delete(key);
                  next.set(targetKey, copy);
                }
                return next;
              });
            }
          } else {
            const { error: rpError } = await supabase
              .from("reading_progress")
              .delete()
              .eq("user_id", userId)
              .eq("book", book)
              .eq("chapter", chapter);

            if (!rpError) {
              setProgress((prev) =>
                prev.filter(
                  (row) => !(row.book === book && row.chapter === chapter)
                )
              );
            }
          }
        } else {
          const nowIso = new Date().toISOString();
          const priorSet =
            activePlanInfo
              ? (planProgressByKey.get(activePlanInfo.planKey) ??
                new Set<string>())
              : new Set<string>();
          const wasComplete = activePlanInfo
            ? computePlanProgress(activePlanInfo.sequence, priorSet).isComplete
            : false;

          const [rpRes, pcpRes] = await Promise.all([
            supabase.from("reading_progress").upsert(
              {
                user_id: userId,
                book,
                chapter,
                read_in_physical_bible: false,
                completed_at: nowIso,
              },
              { onConflict: "user_id,book,chapter" }
            ),
            chapterInActivePlan && activePlanInfo
              ? supabase.from("plan_chapter_progress").upsert(
                  {
                    user_id: userId,
                    plan_key: activePlanInfo.planKey,
                    book,
                    chapter,
                    completed_at: nowIso,
                  },
                  { onConflict: "user_id,plan_key,book,chapter" }
                )
              : Promise.resolve({ error: null }),
          ]);

          if (!rpRes.error && !pcpRes.error) {
            setProgress((prev) => {
              if (
                prev.some(
                  (row) => row.book === book && row.chapter === chapter
                )
              ) {
                return prev;
              }
              return [...prev, { book, chapter }];
            });
            if (chapterInActivePlan && activePlanInfo) {
              const targetKey = activePlanInfo.planKey;
              setPlanProgressByKey((prev) => {
                const next = new Map(prev);
                const copy = new Set(next.get(targetKey) ?? []);
                copy.add(key);
                next.set(targetKey, copy);
                return next;
              });

              if (!wasComplete) {
                const nextSet = new Set(priorSet);
                nextSet.add(key);
                if (
                  computePlanProgress(activePlanInfo.sequence, nextSet)
                    .isComplete
                ) {
                  const [{ data: latestComp }, { data: planRows }] =
                    await Promise.all([
                      supabase
                        .from("plan_completions")
                        .select("completed_at")
                        .eq("user_id", userId)
                        .eq("plan_key", activePlanInfo.planKey)
                        .order("completed_at", { ascending: false })
                        .limit(1)
                        .maybeSingle(),
                      supabase
                        .from("plan_chapter_progress")
                        .select("book, chapter, completed_at")
                        .eq("user_id", userId)
                        .eq("plan_key", activePlanInfo.planKey)
                        .order("completed_at", { ascending: true })
                        .limit(2),
                    ]);

                  const earliestOther = (planRows || []).find(
                    (r) => !(r.book === book && r.chapter === chapter)
                  )?.completed_at;

                  if (
                    shouldRecordPlanCompletion({
                      latestCompletionAt: latestComp?.completed_at,
                      earliestOtherChapterAt: earliestOther,
                    })
                  ) {
                    await supabase.from("plan_completions").insert({
                      user_id: userId,
                      plan_key: activePlanInfo.planKey,
                      plan_title: activePlanInfo.title,
                      total_chapters: activePlanInfo.sequence.length,
                      completed_at: nowIso,
                    });
                  }
                }
              }
            }
          }
        }
      } finally {
        setSavingChapterKey(null);
      }
    },
    [
      activePlanInfo,
      isChapterReadForToggle,
      planProgressByKey,
      savingChapterKey,
      userId,
    ]
  );

  const notesByBookChapter = useMemo(() => {
    const map = new Map<string, PrivateVerseNote[]>();
    for (const note of userNotes) {
      const key = `${note.book}:${note.chapter}`;
      if (!map.has(key)) {
        map.set(key, []);
      }
      map.get(key)!.push(note);
    }
    return map;
  }, [userNotes]);

  const todayChapterKeys = useMemo(() => {
    const keys = new Set<string>();
    if (planResting) return keys;

    if (activeSchedule) {
      const restDays = activeSchedule.rest_days ?? [];
      if (isRestDay(restDays)) return keys;

      const completedKeys =
        planProgressByKey.get(makePlanKey("custom", activeSchedule.id)) ??
        new Set<string>();
      const slots = Array.isArray(activeSchedule.schedule_items)
        ? (activeSchedule.schedule_items as CustomScheduleSlot[])
        : [];
      for (const slot of slots) {
        const seq = resolveTrackSequence(slot.track);
        if (computePlanProgress(seq, completedKeys).isComplete) continue;
        const next = getNextUnreadChapters(
          seq,
          completedKeys,
          slot.chaptersPerDay || 1
        );
        for (const ch of next) {
          keys.add(chapterKey(ch.book, ch.chapter));
        }
      }
      return keys;
    }

    const preset =
      READING_PLAN_PRESETS.find((p) => p.id === selectedPresetId) ||
      READING_PLAN_PRESETS[0];
    const completedKeys =
      planProgressByKey.get(makePlanKey("preset", preset.id)) ??
      new Set<string>();
    if (computePlanProgress(preset.sequence, completedKeys).isComplete) {
      return keys;
    }
    const next = getNextUnreadChapters(
      preset.sequence,
      completedKeys,
      preset.dailyTargetCount
    );
    for (const ch of next) {
      keys.add(chapterKey(ch.book, ch.chapter));
    }
    return keys;
  }, [activeSchedule, planProgressByKey, planResting, selectedPresetId]);

  const plannedChapterKeys = useMemo(() => {
    const keys = new Set<string>();
    if (planResting) return keys;
    if (activeSchedule) {
      const slots = Array.isArray(activeSchedule.schedule_items)
        ? (activeSchedule.schedule_items as CustomScheduleSlot[])
        : [];
      for (const slot of slots) {
        const seq = resolveTrackSequence(slot.track);
        for (const ch of seq) {
          keys.add(chapterKey(ch.book, ch.chapter));
        }
      }
      return keys;
    }

    const preset =
      READING_PLAN_PRESETS.find((p) => p.id === selectedPresetId) ||
      READING_PLAN_PRESETS[0];
    for (const ch of preset.sequence) {
      keys.add(chapterKey(ch.book, ch.chapter));
    }
    return keys;
  }, [activeSchedule, planResting, selectedPresetId]);

  const savedCount = useMemo(
    () =>
      userBookmarks.length + groupConsecutiveHighlights(userHighlights).length,
    [userBookmarks.length, userHighlights]
  );

  const handleDeleteBookmark = useCallback(async (bookmarkId: string) => {
    const supabase = createClient();
    const { error } = await supabase
      .from("verse_bookmarks")
      .delete()
      .eq("id", bookmarkId);
    if (!error) {
      setUserBookmarks((prev) => prev.filter((b) => b.id !== bookmarkId));
    }
  }, []);

  const handleDeleteHighlightGroup = useCallback(async (ids: string[]) => {
    if (ids.length === 0) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("verse_highlights")
      .delete()
      .in("id", ids);
    if (!error) {
      const idSet = new Set(ids);
      setUserHighlights((prev) => prev.filter((h) => !idSet.has(h.id)));
    }
  }, []);

  const headerContent = (
    <div className="pt-4 pb-3 space-y-2.5">
      <QuietPageHeader />

      <div className="text-center space-y-0.5">
        <h1 className="font-serif text-3xl font-medium tracking-tight text-[#1F2937] dark:text-[#F3F2EE]">
          Journey
        </h1>
        <p className="text-xs text-[#6B7280] dark:text-[#A3A19A]">
          Hebrews 12:1–2 · Pressing on
        </p>
      </div>

      {/* Minimal Trail | Notes | Saved Pill Toggle */}
      <div className="flex justify-center pt-0.5">
        <div
          role="tablist"
          aria-label="Journey view"
          className="inline-flex items-center p-1 rounded-full bg-[#F4F1EA] dark:bg-[#252522] border border-[#E6E1D6] dark:border-[#2E2E2B]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "trail"}
            onClick={() => setActiveTab("trail")}
            className={`px-3.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
              activeTab === "trail"
                ? "bg-[#4A6B5D] dark:bg-[#7C9A82] text-white dark:text-[#141413] shadow-2xs"
                : "text-[#6B7280] dark:text-[#A3A19A] hover:text-[#1F2937] dark:hover:text-[#F3F2EE]"
            }`}
          >
            Trail
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "notes"}
            onClick={() => setActiveTab("notes")}
            className={`px-3.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
              activeTab === "notes"
                ? "bg-[#4A6B5D] dark:bg-[#7C9A82] text-white dark:text-[#141413] shadow-2xs"
                : "text-[#6B7280] dark:text-[#A3A19A] hover:text-[#1F2937] dark:hover:text-[#F3F2EE]"
            }`}
          >
            Notes
            {!loading && userNotes.length > 0 && (
              <span
                className={`ml-1.5 text-[10px] ${
                  activeTab === "notes"
                    ? "text-white/80 dark:text-[#141413]/80"
                    : "text-[#6B7280] dark:text-[#A3A19A]"
                }`}
              >
                {userNotes.length}
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "saved"}
            onClick={() => setActiveTab("saved")}
            className={`px-3.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
              activeTab === "saved"
                ? "bg-[#4A6B5D] dark:bg-[#7C9A82] text-white dark:text-[#141413] shadow-2xs"
                : "text-[#6B7280] dark:text-[#A3A19A] hover:text-[#1F2937] dark:hover:text-[#F3F2EE]"
            }`}
          >
            Saved
            {!loading && savedCount > 0 && (
              <span
                className={`ml-1.5 text-[10px] ${
                  activeTab === "saved"
                    ? "text-white/80 dark:text-[#141413]/80"
                    : "text-[#6B7280] dark:text-[#A3A19A]"
                }`}
              >
                {savedCount}
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] dark:bg-[#141413] text-[#1F2937] dark:text-[#F3F2EE] pb-24">
      <Navbar variant="inner" />

      <main className="flex-1 max-w-xl w-full mx-auto px-5 pb-6 space-y-5">
        {loading ? (
          <>
            <div className="sticky top-0 z-30 -mx-5 px-5 bg-[#FAF9F6]/90 dark:bg-[#141413]/90 backdrop-blur-md border-b border-[#E6E1D6]/70 dark:border-[#2E2E2B]/70">
              {headerContent}
            </div>
            <div className="p-8 bg-white dark:bg-[#1E1E1C] border border-[#E6E1D6] dark:border-[#2E2E2B] rounded-2xl flex items-center justify-center text-xs text-[#6B7280] dark:text-[#A3A19A]">
              <Loader2 className="w-4 h-4 animate-spin mr-2" />
              Loading trail...
            </div>
          </>
        ) : activeTab === "trail" ? (
          <WaystoneTrail
            completedByBook={completedByBook}
            isChapterRead={isChapterReadForToggle}
            notesByBookChapter={notesByBookChapter}
            todayChapterKeys={todayChapterKeys}
            plannedChapterKeys={plannedChapterKeys}
            onToggleChapterRead={handleToggleChapterRead}
            savingChapterKey={savingChapterKey}
            stickyHeader={headerContent}
          />
        ) : activeTab === "notes" ? (
          <>
            <div className="sticky top-0 z-30 -mx-5 px-5 bg-[#FAF9F6]/90 dark:bg-[#141413]/90 backdrop-blur-md border-b border-[#E6E1D6]/70 dark:border-[#2E2E2B]/70">
              {headerContent}
            </div>
            <JourneyNotesView notes={userNotes} />
          </>
        ) : (
          <>
            <div className="sticky top-0 z-30 -mx-5 px-5 bg-[#FAF9F6]/90 dark:bg-[#141413]/90 backdrop-blur-md border-b border-[#E6E1D6]/70 dark:border-[#2E2E2B]/70">
              {headerContent}
            </div>
            <JourneySavedView
              bookmarks={userBookmarks}
              highlights={userHighlights}
              onDeleteBookmark={handleDeleteBookmark}
              onDeleteHighlightGroup={handleDeleteHighlightGroup}
            />
          </>
        )}
      </main>
    </div>
  );
}
