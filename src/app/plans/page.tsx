"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Award,
  BookOpen,
  Check,
  ChevronDown,
  Loader2,
  MoreHorizontal,
  PauseCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Users,
} from "lucide-react";
import Navbar from "@/components/ui/Navbar";
import QuietPageHeader from "@/components/ui/QuietPageHeader";
import NewPlanFlow, { type NewPlanResult } from "@/components/plans/NewPlanFlow";
import SwitchPlanModal from "@/components/plans/SwitchPlanModal";
import { safeGetStorageItem, safeSetStorageItem } from "@/lib/storage/safe-storage";
import { createClient } from "@/lib/supabase/client";
import type { Json } from "@/lib/types/database";
import {
  buildKeepFinishedChapterRows,
  computePlanProgress,
  countOverlappingFinishedChapters,
  formatCompletionDate,
  groupPlanProgressByKey,
  makePlanKey,
} from "@/lib/plans/plan-lifecycle";
import {
  READING_PLAN_PRESETS,
  WEEKDAYS,
  chapterKey,
  formatShortCalendarDate,
  getScheduledCircleReading,
  isPresetPlanId,
  parseSharedPlan,
  resolveTrackSequence,
  type ChapterRef,
  type CustomScheduleSlot,
} from "@/lib/plans/reading-plans";

interface PlanCompletionRow {
  id: string;
  plan_key: string;
  plan_title: string;
  total_chapters: number;
  completed_at: string;
}

interface CustomScheduleRow {
  id: string;
  title: string;
  rest_days: number[];
  schedule_items: CustomScheduleSlot[];
  is_active: boolean;
}

interface CirclePlanRow {
  id: string;
  name: string;
  shared_plan_id: string | null;
  shared_plan_start_date: string | null;
}

type PlanSwitchTarget =
  | {
      kind: "preset";
      presetId: "nt-90" | "gospels-psalms";
      title: string;
      sequence: ChapterRef[];
      toastMessage?: string;
    }
  | {
      kind: "existing-custom";
      scheduleId: string;
      title: string;
      sequence: ChapterRef[];
    }
  | {
      kind: "new-custom";
      title: string;
      restDays: number[];
      items: CustomScheduleSlot[];
      sequence: ChapterRef[];
      toastMessage?: string;
      circleId?: string;
    };

interface PendingPlanSwitch {
  target: PlanSwitchTarget;
  overlapCount: number;
  totalChapters: number;
}

function getScheduleSequence(items: CustomScheduleSlot[]): ChapterRef[] {
  const seen = new Set<string>();
  const seq: ChapterRef[] = [];
  for (const item of items) {
    for (const ch of resolveTrackSequence(item.track)) {
      const k = chapterKey(ch.book, ch.chapter);
      if (!seen.has(k)) {
        seen.add(k);
        seq.push(ch);
      }
    }
  }
  return seq;
}

export default function PlansPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [planId, setPlanId] = useState<"nt-90" | "gospels-psalms">("nt-90");
  const [planResting, setPlanResting] = useState(false);
  const [completedKeys, setCompletedKeys] = useState<Set<string>>(new Set());
  const [planProgressByKey, setPlanProgressByKey] = useState<
    Map<string, Set<string>>
  >(() => new Map());
  const [completions, setCompletions] = useState<PlanCompletionRow[]>([]);
  const [completedHistoryOpen, setCompletedHistoryOpen] = useState(false);
  const [customSchedules, setCustomSchedules] = useState<CustomScheduleRow[]>(
    []
  );
  const [circlePlans, setCirclePlans] = useState<CirclePlanRow[]>([]);

  const [newPlanOpen, setNewPlanOpen] = useState(false);
  const [pendingSwitch, setPendingSwitch] = useState<PendingPlanSwitch | null>(
    null
  );
  const [switchingPlan, setSwitchingPlan] = useState(false);
  const [activeDetailsOpen, setActiveDetailsOpen] = useState(false);
  const [expandedPlanIds, setExpandedPlanIds] = useState<Set<string>>(
    () => new Set()
  );
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [syncingCircleId, setSyncingCircleId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setFeedback(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setFeedback(null);
      toastTimerRef.current = null;
    }, 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!openMenuId) return;
    function handleClickOutside(e: MouseEvent) {
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-plan-menu]")) return;
      setOpenMenuId(null);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [openMenuId]);

  function togglePlanDetails(id: string) {
    setExpandedPlanIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  const loadPlans = useCallback(async () => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      router.replace("/login");
      return;
    }
    setUserId(user.id);

    const saved = safeGetStorageItem("selected_reading_plan");
    if (saved === "nt-90" || saved === "gospels-psalms") {
      setPlanId(saved);
    }

    const [
      { data: rows },
      { data: planProgRows },
      { data: completionRows },
      { data: schedRows },
      { data: memberRows },
      { data: profileRow },
    ] = await Promise.all([
      supabase
        .from("reading_progress")
        .select("book, chapter")
        .eq("user_id", user.id),
      supabase
        .from("plan_chapter_progress")
        .select("plan_key, book, chapter")
        .eq("user_id", user.id),
      supabase
        .from("plan_completions")
        .select("id, plan_key, plan_title, total_chapters, completed_at")
        .eq("user_id", user.id)
        .order("completed_at", { ascending: false })
        .limit(30),
      supabase
        .from("custom_schedules")
        .select("id, title, rest_days, schedule_items, is_active")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("circle_members")
        .select("circles ( id, name, shared_plan_id, shared_plan_start_date )")
        .eq("user_id", user.id),
      supabase
        .from("profiles")
        .select("active_plan_id, plan_resting")
        .eq("id", user.id)
        .maybeSingle(),
    ]);

    if (isPresetPlanId(profileRow?.active_plan_id)) {
      setPlanId(profileRow.active_plan_id);
      if (typeof window !== "undefined") {
        localStorage.setItem("selected_reading_plan", profileRow.active_plan_id);
      }
    }
    setPlanResting(Boolean(profileRow?.plan_resting));

    const set = new Set<string>();
    for (const r of rows || []) {
      set.add(chapterKey(r.book, r.chapter));
    }
    setCompletedKeys(set);
    setPlanProgressByKey(groupPlanProgressByKey(planProgRows || []));
    setCompletions(completionRows || []);

    setCustomSchedules(
      (schedRows || []).map((s) => ({
        id: s.id,
        title: s.title,
        rest_days: s.rest_days ?? [],
        schedule_items: Array.isArray(s.schedule_items)
          ? (s.schedule_items as unknown as CustomScheduleSlot[])
          : [],
        is_active: s.is_active,
      }))
    );

    const circles: CirclePlanRow[] = [];
    for (const m of memberRows || []) {
      const c = (
        m as unknown as {
          circles: CirclePlanRow | null;
        }
      ).circles;
      if (c && c.shared_plan_id) {
        circles.push(c);
      }
    }
    setCirclePlans(circles);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadPlans();
    });
    return () => {
      active = false;
    };
  }, [loadPlans]);

  const activeCustom = customSchedules.find((s) => s.is_active) || null;
  const activePreset =
    READING_PLAN_PRESETS.find((p) => p.id === planId) ||
    READING_PLAN_PRESETS[0];

  function getExistingProgressForTarget(
    target: PlanSwitchTarget
  ): Set<string> | undefined {
    if (target.kind === "preset") {
      return planProgressByKey.get(makePlanKey("preset", target.presetId));
    }
    if (target.kind === "existing-custom") {
      return planProgressByKey.get(makePlanKey("custom", target.scheduleId));
    }
    if (target.circleId) {
      return planProgressByKey.get(makePlanKey("circle", target.circleId));
    }
    return undefined;
  }

  async function executePlanSwitch(
    target: PlanSwitchTarget,
    mode: "keep" | "fresh"
  ) {
    if (!userId || switchingPlan) return;
    setSwitchingPlan(true);
    if (target.kind === "new-custom" && target.circleId) {
      setSyncingCircleId(target.circleId);
    }

    try {
      const supabase = createClient();

      if (target.kind === "preset") {
        setPlanId(target.presetId);
        safeSetStorageItem("selected_reading_plan", target.presetId);

        const targetPlanKey = makePlanKey("preset", target.presetId);
        const ops: PromiseLike<{ error: unknown }>[] = [
          supabase
            .from("profiles")
            .update({ active_plan_id: target.presetId, plan_resting: false })
            .eq("id", userId),
          supabase
            .from("custom_schedules")
            .update({ is_active: false })
            .eq("user_id", userId),
        ];

        if (mode === "fresh") {
          ops.push(
            supabase
              .from("plan_chapter_progress")
              .delete()
              .eq("user_id", userId)
              .eq("plan_key", targetPlanKey)
          );
        } else {
          const rows = buildKeepFinishedChapterRows(
            userId,
            targetPlanKey,
            target.sequence,
            completedKeys,
            planProgressByKey.get(targetPlanKey)
          );
          if (rows.length > 0) {
            ops.push(
              supabase
                .from("plan_chapter_progress")
                .upsert(rows, {
                  onConflict: "user_id,plan_key,book,chapter",
                  ignoreDuplicates: true,
                })
            );
          }
        }

        const results = await Promise.all(ops);
        if (results.some((r) => r.error)) {
          await loadPlans();
          showToast("Could not switch plans. Please try again.");
          return;
        }
        await loadPlans();
        showToast(target.toastMessage ?? "Reading plan updated.");
        return;
      }

      if (target.kind === "existing-custom") {
        const { error: deactivateErr } = await supabase
          .from("custom_schedules")
          .update({ is_active: false })
          .eq("user_id", userId);
        if (deactivateErr) {
          showToast("Could not switch plans. Please try again.");
          return;
        }
        const { error: activateErr } = await supabase
          .from("custom_schedules")
          .update({ is_active: true })
          .eq("id", target.scheduleId);
        if (activateErr) {
          showToast("Could not activate the selected plan. Please try again.");
          await loadPlans();
          return;
        }

        const targetPlanKey = makePlanKey("custom", target.scheduleId);
        const ops: PromiseLike<{ error: unknown }>[] = [
          supabase
            .from("profiles")
            .update({ plan_resting: false })
            .eq("id", userId),
        ];

        if (mode === "fresh") {
          ops.push(
            supabase
              .from("plan_chapter_progress")
              .delete()
              .eq("user_id", userId)
              .eq("plan_key", targetPlanKey)
          );
        } else {
          const rows = buildKeepFinishedChapterRows(
            userId,
            targetPlanKey,
            target.sequence,
            completedKeys,
            planProgressByKey.get(targetPlanKey)
          );
          if (rows.length > 0) {
            ops.push(
              supabase
                .from("plan_chapter_progress")
                .upsert(rows, {
                  onConflict: "user_id,plan_key,book,chapter",
                  ignoreDuplicates: true,
                })
            );
          }
        }

        const results = await Promise.all(ops);
        if (results.some((r) => r.error)) {
          await loadPlans();
          showToast("Could not finish switching plans. Please try again.");
          return;
        }
        await loadPlans();
        showToast("Reading plan switched.");
        return;
      }

      // target.kind === "new-custom"
      const { error: deactivateErr } = await supabase
        .from("custom_schedules")
        .update({ is_active: false })
        .eq("user_id", userId);
      if (deactivateErr) {
        showToast("Could not switch plans. Please try again.");
        return;
      }

      const { data: inserted, error: insertErr } = await supabase
        .from("custom_schedules")
        .insert({
          user_id: userId,
          title: target.title,
          rest_days: target.restDays,
          schedule_items: target.items as unknown as Json,
          is_active: true,
        })
        .select("id")
        .single();

      if (insertErr || !inserted) {
        showToast("Could not save your new plan. Please try again.");
        await loadPlans();
        return;
      }

      const ops: PromiseLike<unknown>[] = [
        supabase
          .from("profiles")
          .update({ plan_resting: false })
          .eq("id", userId),
      ];

      if (mode === "keep") {
        const sourcePlanKeys = target.circleId
          ? planProgressByKey.get(makePlanKey("circle", target.circleId))
          : undefined;
        const rows = buildKeepFinishedChapterRows(
          userId,
          makePlanKey("custom", inserted.id),
          target.sequence,
          completedKeys,
          sourcePlanKeys
        );
        if (rows.length > 0) {
          ops.push(
            supabase
              .from("plan_chapter_progress")
              .upsert(rows, { onConflict: "user_id,plan_key,book,chapter" })
          );
        }
      }

      await Promise.all(ops);
      await loadPlans();
      showToast(target.toastMessage ?? `"${target.title}" activated.`);
    } finally {
      setPendingSwitch(null);
      setSwitchingPlan(false);
      setSyncingCircleId(null);
      setOpenMenuId(null);
    }
  }

  function requestPlanSwitch(target: PlanSwitchTarget) {
    if (!userId) return;
    setOpenMenuId(null);
    const existingPlanKeys = getExistingProgressForTarget(target);
    const overlap = countOverlappingFinishedChapters(
      target.sequence,
      completedKeys,
      existingPlanKeys
    );

    if (overlap.shouldPrompt) {
      setPendingSwitch({
        target,
        overlapCount: overlap.overlapCount,
        totalChapters: overlap.totalChapters,
      });
      return;
    }

    void executePlanSwitch(target, "fresh");
  }

  function selectPresetPlan(
    id: "nt-90" | "gospels-psalms",
    toastMessage?: string
  ) {
    const preset =
      READING_PLAN_PRESETS.find((p) => p.id === id) || READING_PLAN_PRESETS[0];
    requestPlanSwitch({
      kind: "preset",
      presetId: preset.id,
      title: preset.title,
      sequence: preset.sequence,
      toastMessage,
    });
  }

  async function handleResumePlan() {
    if (!userId) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("profiles")
      .update({ plan_resting: false })
      .eq("id", userId);
    if (error) {
      showToast("Could not resume plan. Please try again.");
      return;
    }
    await loadPlans();
    showToast("Reading plan resumed.");
  }

  async function handleRestartPlan(planKey: string, title: string) {
    if (!userId) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("plan_chapter_progress")
      .delete()
      .eq("user_id", userId)
      .eq("plan_key", planKey);
    if (error) {
      showToast("Could not restart plan. Please try again.");
      return;
    }
    await supabase
      .from("profiles")
      .update({ plan_resting: false })
      .eq("id", userId);
    setOpenMenuId(null);
    await loadPlans();
    showToast(`Restarted "${title}" at 0% (Journey kept intact).`);
  }

  async function handleRestFromPlans() {
    if (!userId) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("profiles")
      .update({ plan_resting: true })
      .eq("id", userId);
    if (error) {
      showToast("Could not pause plan. Please try again.");
      return;
    }
    setOpenMenuId(null);
    await loadPlans();
    showToast("Resting from reading plans. Your progress is saved.");
  }

  function handleNewPlanComplete(result: NewPlanResult) {
    if (!userId) return;
    setNewPlanOpen(false);

    if (result.kind === "preset" && result.presetId) {
      selectPresetPlan(result.presetId);
      return;
    }

    const items: CustomScheduleSlot[] = [
      {
        timeOfDay: "Morning",
        track: result.books.join(", "),
        chaptersPerDay: result.chaptersPerDay,
      },
    ];
    const sequence = getScheduleSequence(items);
    requestPlanSwitch({
      kind: "new-custom",
      title: result.title,
      restDays: result.restDays,
      items,
      sequence,
      toastMessage: `"${result.title}" activated.`,
    });
  }

  const restDayBusyRef = useRef(false);

  async function handleToggleActiveRestDay(day: number) {
    if (!activeCustom || restDayBusyRef.current) return;
    const prevRest = activeCustom.rest_days;
    const isRemoving = prevRest.includes(day);
    if (!isRemoving && prevRest.length >= 6) {
      showToast("Keep at least 1 reading day each week.");
      return;
    }
    const nextRest = isRemoving
      ? prevRest.filter((d) => d !== day)
      : [...prevRest, day];

    restDayBusyRef.current = true;
    setCustomSchedules((prev) =>
      prev.map((s) =>
        s.id === activeCustom.id ? { ...s, rest_days: nextRest } : s
      )
    );
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("custom_schedules")
        .update({ rest_days: nextRest })
        .eq("id", activeCustom.id);
      if (error) {
        setCustomSchedules((prev) =>
          prev.map((s) =>
            s.id === activeCustom.id ? { ...s, rest_days: prevRest } : s
          )
        );
        showToast("Could not update rest days. Please try again.");
      }
    } finally {
      restDayBusyRef.current = false;
    }
  }

  function handleActivateSchedule(sched: CustomScheduleRow) {
    if (!userId) return;
    requestPlanSwitch({
      kind: "existing-custom",
      scheduleId: sched.id,
      title: sched.title,
      sequence: getScheduleSequence(sched.schedule_items),
    });
  }

  function handleLeaveCustomSchedule() {
    if (!userId) return;
    selectPresetPlan(activePreset.id, "Switched back to preset plan.");
  }

  async function handleDeleteSchedule(id: string) {
    const supabase = createClient();
    const { error } = await supabase.from("custom_schedules").delete().eq("id", id);
    if (error) {
      showToast("Could not delete reading plan. Please try again.");
      return;
    }
    if (userId) {
      await supabase
        .from("plan_chapter_progress")
        .delete()
        .eq("user_id", userId)
        .eq("plan_key", makePlanKey("custom", id));
    }
    setOpenMenuId(null);
    await loadPlans();
    showToast("Reading plan deleted.");
  }

  function handleSyncCirclePlan(circle: CirclePlanRow) {
    if (!userId || !circle.shared_plan_id) return;
    const parsed = parseSharedPlan(circle.shared_plan_id);
    if (!parsed) return;

    if (parsed.kind === "preset") {
      selectPresetPlan(
        parsed.preset.id,
        `Synced to "${parsed.preset.title}".`
      );
      return;
    }

    const items: CustomScheduleSlot[] = [
      {
        timeOfDay: "Morning",
        track: parsed.custom.books.join(", "),
        chaptersPerDay: parsed.custom.chaptersPerDay,
      },
    ];
    const sequence = getScheduleSequence(items);
    requestPlanSwitch({
      kind: "new-custom",
      title: parsed.custom.title,
      restDays: parsed.custom.restDays,
      items,
      sequence,
      circleId: circle.id,
      toastMessage: `Synced to "${parsed.custom.title}".`,
    });
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9F6] dark:bg-[#141413]">
        <Loader2 className="w-6 h-6 animate-spin text-[#4A6B5D] dark:text-[#7C9A82]" />
      </div>
    );
  }

  const activePlanKey = activeCustom
    ? makePlanKey("custom", activeCustom.id)
    : makePlanKey("preset", activePreset.id);
  const activePlanTitle = activeCustom ? activeCustom.title : activePreset.title;
  const activeSequence = activeCustom
    ? getScheduleSequence(activeCustom.schedule_items)
    : activePreset.sequence;
  const activePlanProgress = computePlanProgress(
    activeSequence,
    planProgressByKey.get(activePlanKey) ?? new Set<string>()
  );
  const activeDone = activePlanProgress.completed;
  const activeTotal = activePlanProgress.total;
  const activePct = activePlanProgress.pct;
  const activeDailyCount = activeCustom
    ? activeCustom.schedule_items.reduce(
        (sum, s) => sum + (s.chaptersPerDay || 1),
        0
      )
    : activePreset.dailyTargetCount;
  const activeRestSummary =
    activeCustom && activeCustom.rest_days.length > 0
      ? WEEKDAYS.filter((w) => activeCustom.rest_days.includes(w.day))
          .map((w) => w.short)
          .join(", ")
      : "None";

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] dark:bg-[#141413] text-[#1F2937] dark:text-[#F3F2EE] pb-24">
      <Navbar />

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 sm:px-6 pt-6 space-y-6">
        <QuietPageHeader
          title="Reading Plans"
          rightSlot={
            <button
              type="button"
              onClick={() => setNewPlanOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#4A6B5D] hover:bg-[#3D5A4E] dark:bg-[#63826A] dark:hover:bg-[#7C9A82] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Plan</span>
            </button>
          }
        />

        {feedback && (
          <div className="px-4 py-2.5 rounded-xl bg-[#EBF1EE] dark:bg-[#202923] border border-[#CFE0D6] dark:border-[#3A4D40] text-xs font-medium text-[#3D5A4E] dark:text-[#A3C4AE]">
            {feedback}
          </div>
        )}

        {/* Active Personal Plan */}
        <section className="space-y-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A19A]">
            Active Plan
          </h2>

          <div className="bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-2xl p-4 sm:p-5 space-y-3">
            {planResting ? (
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="font-editorial text-lg font-semibold text-[#1F2937] dark:text-[#F3F2EE]">
                    Resting from plans
                  </p>
                  <p className="text-xs text-[#6B7280] dark:text-[#A1A19A]">
                    Your progress is saved. Pick any plan below whenever you&apos;re ready.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleResumePlan}
                  className="px-3.5 py-2 rounded-xl bg-[#4A6B5D] hover:bg-[#3D5A4E] dark:bg-[#63826A] dark:hover:bg-[#7C9A82] text-white text-xs font-semibold shrink-0 transition-colors cursor-pointer"
                >
                  Resume
                </button>
              </div>
            ) : (
            <>
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                aria-expanded={activeDetailsOpen}
                onClick={() => setActiveDetailsOpen((v) => !v)}
                className="flex items-center gap-2 min-w-0 text-left cursor-pointer group"
              >
                <BookOpen className="w-4 h-4 text-[#4A6B5D] dark:text-[#7C9A82] shrink-0" />
                <h3 className="font-editorial text-lg font-semibold text-[#1F2937] dark:text-[#F3F2EE] truncate">
                  {activePlanTitle}
                </h3>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[#6B7280] dark:text-[#A1A19A] shrink-0 transition-transform ${
                    activeDetailsOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-medium text-[#4A6B5D] dark:text-[#7C9A82] tabular-nums">
                  {activePct}%
                </span>

                <div className="relative" data-plan-menu>
                  <button
                    type="button"
                    aria-label="Active plan options"
                    aria-haspopup="menu"
                    aria-expanded={openMenuId === "active"}
                    onClick={() =>
                      setOpenMenuId((cur) =>
                        cur === "active" ? null : "active"
                      )
                    }
                    className="p-1.5 rounded-lg border border-[#E6E1D6] dark:border-[#2C2C28] bg-[#FAF9F6] dark:bg-[#141413] text-[#6B7280] dark:text-[#A1A19A] hover:text-[#1F2937] dark:hover:text-[#F3F2EE] transition-colors cursor-pointer"
                  >
                    <MoreHorizontal className="w-4 h-4" />
                  </button>

                  {openMenuId === "active" && (
                    <div
                      role="menu"
                      className="absolute right-0 mt-1.5 w-48 rounded-xl border border-[#E6E1D6] dark:border-[#2C2C28] bg-white dark:bg-[#1C1C1A] shadow-lg py-1 z-20"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() =>
                          handleRestartPlan(activePlanKey, activePlanTitle)
                        }
                        className="w-full text-left px-3 py-2 text-xs text-[#1F2937] dark:text-[#F3F2EE] hover:bg-[#F4F1EA] dark:hover:bg-[#262623] transition-colors cursor-pointer flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-[#4A6B5D]" />
                        <span>Restart plan (0%)</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleRestFromPlans}
                        className="w-full text-left px-3 py-2 text-xs text-[#1F2937] dark:text-[#F3F2EE] hover:bg-[#F4F1EA] dark:hover:bg-[#262623] transition-colors cursor-pointer flex items-center gap-1.5"
                      >
                        <PauseCircle className="w-3.5 h-3.5 text-[#4A6B5D]" />
                        <span>Rest for now</span>
                      </button>
                      {activeCustom && (
                        <>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={handleLeaveCustomSchedule}
                            className="w-full text-left px-3 py-2 text-xs text-[#1F2937] dark:text-[#F3F2EE] hover:bg-[#F4F1EA] dark:hover:bg-[#262623] transition-colors cursor-pointer"
                          >
                            Switch to preset
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() =>
                              handleDeleteSchedule(activeCustom.id)
                            }
                            className="w-full text-left px-3 py-2 text-xs text-red-600 dark:text-red-400 hover:bg-[#F4F1EA] dark:hover:bg-[#262623] transition-colors cursor-pointer flex items-center gap-1.5"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete plan</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Progress bar */}
            <div className="h-2 w-full rounded-full bg-[#F4F1EA] dark:bg-[#262623] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#4A6B5D] dark:bg-[#63826A] transition-all duration-300"
                style={{ width: `${activePct}%` }}
              />
            </div>

            {/* Collapsible details & rest days */}
            {activeDetailsOpen && (
              <div className="pt-2 border-t border-[#F0ECE3] dark:border-[#2C2C28] space-y-3">
                <p className="text-xs text-[#6B7280] dark:text-[#A1A19A]">
                  {activeCustom ? "Custom" : "Preset"} · {activeDailyCount} ch/day ·{" "}
                  {activeDone}/{activeTotal} chapters
                  {activeCustom ? ` · Rest: ${activeRestSummary}` : ""}
                </p>

                {activeCustom && (
                  <div className="grid grid-cols-7 gap-1.5">
                    {WEEKDAYS.map((w) => {
                      const isRest = activeCustom.rest_days.includes(w.day);
                      return (
                        <button
                          key={w.day}
                          type="button"
                          onClick={() => handleToggleActiveRestDay(w.day)}
                          aria-pressed={isRest}
                          className={`py-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                            isRest
                              ? "bg-[#4A6B5D] dark:bg-[#63826A] text-white border-[#4A6B5D] dark:border-[#63826A]"
                              : "bg-[#FAF9F6] dark:bg-[#141413] text-[#6B7280] dark:text-[#A1A19A] border-[#E6E1D6] dark:border-[#2C2C28] hover:border-[#4A6B5D]/60"
                          }`}
                        >
                          {w.short}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
            </>
            )}
          </div>
        </section>

        {/* Saved Plans List */}
        <section className="space-y-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A19A]">
            Saved Plans
          </h2>

          <div className="bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-2xl divide-y divide-[#F0ECE3] dark:divide-[#2C2C28] overflow-visible">
            {customSchedules.map((sched) => {
              const schedDaily = sched.schedule_items.reduce(
                (sum, s) => sum + (s.chaptersPerDay || 1),
                0
              );
              const schedTotal = getScheduleSequence(sched.schedule_items).length;
              const isExpanded = expandedPlanIds.has(sched.id);
              return (
                <div key={sched.id} className="px-4 py-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => togglePlanDetails(sched.id)}
                      className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span className="text-sm font-medium text-[#1F2937] dark:text-[#F3F2EE] truncate">
                        {sched.title}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-[#6B7280] dark:text-[#A1A19A] shrink-0 transition-transform ${
                          isExpanded ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {!planResting && sched.is_active ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EBF1EE] dark:bg-[#202923] text-[11px] font-semibold text-[#4A6B5D] dark:text-[#7C9A82]">
                          <Check className="w-3 h-3" />
                          Active
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={switchingPlan}
                          onClick={() => handleActivateSchedule(sched)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#4A6B5D] hover:bg-[#3D5A4E] dark:bg-[#63826A] dark:hover:bg-[#7C9A82] disabled:opacity-50 text-white text-xs font-medium transition-colors cursor-pointer shrink-0"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Use Plan</span>
                        </button>
                      )}

                      <div className="relative" data-plan-menu>
                        <button
                          type="button"
                          aria-label={`Options for ${sched.title}`}
                          aria-haspopup="menu"
                          aria-expanded={openMenuId === sched.id}
                          onClick={() =>
                            setOpenMenuId((cur) =>
                              cur === sched.id ? null : sched.id
                            )
                          }
                          className="p-1.5 rounded-lg text-[#6B7280] dark:text-[#A1A19A] hover:bg-[#F4F1EA] dark:hover:bg-[#262623] transition-colors cursor-pointer"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>

                        {openMenuId === sched.id && (
                          <div
                            role="menu"
                            className="absolute right-0 mt-1.5 w-36 rounded-xl border border-[#E6E1D6] dark:border-[#2C2C28] bg-white dark:bg-[#1C1C1A] shadow-lg py-1 z-20"
                          >
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => handleDeleteSchedule(sched.id)}
                              className="w-full text-left px-3 py-2 text-xs text-red-600 dark:text-red-400 hover:bg-[#F4F1EA] dark:hover:bg-[#262623] transition-colors cursor-pointer flex items-center gap-1.5"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {isExpanded && (
                    <p className="text-xs text-[#6B7280] dark:text-[#A1A19A]">
                      Custom · {schedDaily} ch/day · {schedTotal} chapters
                    </p>
                  )}
                </div>
              );
            })}

            {READING_PLAN_PRESETS.map((preset) => {
              const isCurrent = !planResting && !activeCustom && planId === preset.id;
              const isExpanded = expandedPlanIds.has(preset.id);
              return (
                <div key={preset.id} className="px-4 py-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => togglePlanDetails(preset.id)}
                      className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span className="text-sm font-medium text-[#1F2937] dark:text-[#F3F2EE] truncate">
                        {preset.title}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-[#6B7280] dark:text-[#A1A19A] shrink-0 transition-transform ${
                          isExpanded ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    {isCurrent ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EBF1EE] dark:bg-[#202923] text-[11px] font-semibold text-[#4A6B5D] dark:text-[#7C9A82] shrink-0">
                        <Check className="w-3 h-3" />
                        Active
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={switchingPlan}
                        onClick={() => selectPresetPlan(preset.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#4A6B5D] hover:bg-[#3D5A4E] dark:bg-[#63826A] dark:hover:bg-[#7C9A82] disabled:opacity-50 text-white text-xs font-medium transition-colors cursor-pointer shrink-0"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Use Plan</span>
                      </button>
                    )}
                  </div>

                  {isExpanded && (
                    <p className="text-xs text-[#6B7280] dark:text-[#A1A19A]">
                      Preset · {preset.dailyTargetCount} ch/day ·{" "}
                      {preset.sequence.length} chapters
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Active Circle Plans */}
        <section className="space-y-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A19A]">
            Circle Plans
          </h2>

          {circlePlans.length === 0 ? (
            <div className="bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-[#1F2937] dark:text-[#F3F2EE]">
                  No Circle plan
                </p>
                <p className="text-xs text-[#6B7280] dark:text-[#A1A19A]">
                  Set one in Circle settings.
                </p>
              </div>
              <Link
                href="/social"
                className="px-3 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-[#2C2C28] text-xs font-medium text-[#4A6B5D] dark:text-[#7C9A82] hover:bg-[#EBF1EE] dark:hover:bg-[#202923] transition-colors shrink-0"
              >
                Circles
              </Link>
            </div>
          ) : (
            <div className="space-y-2.5">
              {circlePlans.map((circle) => {
                const parsed = parseSharedPlan(circle.shared_plan_id);
                if (!parsed) return null;

                const title =
                  parsed.kind === "preset"
                    ? parsed.preset.title
                    : parsed.custom.title;
                const seq =
                  parsed.kind === "preset"
                    ? parsed.preset.sequence
                    : resolveTrackSequence(parsed.custom.books.join(", "));
                const circleProg = computePlanProgress(
                  seq,
                  planProgressByKey.get(makePlanKey("circle", circle.id)) ??
                    new Set<string>()
                );
                const done = circleProg.completed;
                const pct = circleProg.pct;
                const daily =
                  parsed.kind === "preset"
                    ? parsed.preset.dailyTargetCount
                    : parsed.custom.chaptersPerDay;
                const restDays =
                  parsed.kind === "custom" ? parsed.custom.restDays : [];
                const restLabels =
                  restDays.length > 0
                    ? restDays
                        .map(
                          (d) => WEEKDAYS.find((w) => w.day === d)?.short || ""
                        )
                        .filter(Boolean)
                        .join(", ")
                    : null;
                const schedule = getScheduledCircleReading({
                  sequence: seq,
                  chaptersPerDay: daily,
                  restDays,
                  startDate: circle.shared_plan_start_date,
                });
                const startDateLabel = formatShortCalendarDate(
                  schedule.startDateKey
                );
                const scheduleSummary =
                  schedule.status === "upcoming"
                    ? `Starts ${startDateLabel}`
                    : schedule.status === "completed"
                      ? `Finished · Started ${startDateLabel}`
                      : `Day ${schedule.dayNumber}/${schedule.totalReadingDays} · Started ${startDateLabel}`;
                const isExpanded = expandedPlanIds.has(`circle-${circle.id}`);

                return (
                  <div
                    key={circle.id}
                    className="bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-2xl p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() => togglePlanDetails(`circle-${circle.id}`)}
                        className="space-y-0.5 min-w-0 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#4A6B5D] dark:text-[#7C9A82]">
                          <Users className="w-3 h-3 shrink-0" />
                          <span className="truncate">{circle.name}</span>
                        </div>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <h3 className="font-editorial text-base font-semibold text-[#1F2937] dark:text-[#F3F2EE] truncate">
                            {title}
                          </h3>
                          <ChevronDown
                            className={`w-3.5 h-3.5 text-[#6B7280] dark:text-[#A1A19A] shrink-0 transition-transform ${
                              isExpanded ? "rotate-180" : ""
                            }`}
                          />
                        </div>
                      </button>

                      <button
                        type="button"
                        disabled={syncingCircleId === circle.id}
                        onClick={() => handleSyncCirclePlan(circle)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#4A6B5D] hover:bg-[#3D5A4E] dark:bg-[#63826A] dark:hover:bg-[#7C9A82] text-white text-xs font-medium transition-colors cursor-pointer shrink-0"
                      >
                        {syncingCircleId === circle.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3 h-3" />
                        )}
                        <span>Use Plan</span>
                      </button>
                    </div>

                    <div className="h-1.5 w-full rounded-full bg-[#F4F1EA] dark:bg-[#262623] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#4A6B5D] dark:bg-[#63826A] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    {isExpanded && (
                      <p className="text-xs text-[#6B7280] dark:text-[#A1A19A]">
                        {daily} ch/day · {done}/{seq.length} ({pct}%)
                        {restLabels ? ` · Rest: ${restLabels}` : ""}
                        {` · ${scheduleSummary}`}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Collapsible Completed Plans History */}
        {completions.length > 0 && (
          <section className="space-y-2">
            <button
              type="button"
              aria-expanded={completedHistoryOpen}
              onClick={() => setCompletedHistoryOpen((v) => !v)}
              className="w-full flex items-center justify-between text-left cursor-pointer group"
            >
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A19A]">
                <Award className="w-3.5 h-3.5 text-[#4A6B5D] dark:text-[#7C9A82]" />
                <span>Completed ({completions.length})</span>
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#6B7280] dark:text-[#A1A19A] transition-transform ${
                  completedHistoryOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {completedHistoryOpen && (
              <div className="bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-2xl divide-y divide-[#F0ECE3] dark:divide-[#2C2C28]">
                {completions.map((item) => (
                  <div
                    key={item.id}
                    className="px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#1F2937] dark:text-[#F3F2EE] truncate">
                        {item.plan_title}
                      </p>
                      <p className="text-[11px] text-[#6B7280] dark:text-[#A1A19A]">
                        {item.total_chapters} chapters · Finished{" "}
                        {formatCompletionDate(item.completed_at)}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EBF1EE] dark:bg-[#202923] text-[10.5px] font-semibold text-[#4A6B5D] dark:text-[#7C9A82] shrink-0">
                      <Check className="w-3 h-3" />
                      100%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      <NewPlanFlow
        open={newPlanOpen}
        mode="personal"
        saving={switchingPlan}
        initialPresetId={planId}
        onClose={() => setNewPlanOpen(false)}
        onComplete={handleNewPlanComplete}
      />

      <SwitchPlanModal
        open={Boolean(pendingSwitch)}
        planTitle={pendingSwitch?.target.title ?? ""}
        overlapCount={pendingSwitch?.overlapCount ?? 0}
        totalChapters={pendingSwitch?.totalChapters ?? 0}
        saving={switchingPlan}
        onKeepFinished={() => {
          if (pendingSwitch) {
            return executePlanSwitch(pendingSwitch.target, "keep");
          }
        }}
        onStartFresh={() => {
          if (pendingSwitch) {
            return executePlanSwitch(pendingSwitch.target, "fresh");
          }
        }}
        onCancel={() => {
          if (!switchingPlan) setPendingSwitch(null);
        }}
      />
    </div>
  );
}
