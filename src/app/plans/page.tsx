"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  BookOpen,
  Check,
  ChevronDown,
  Loader2,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Trash2,
  Users,
} from "lucide-react";
import Navbar from "@/components/ui/Navbar";
import QuietPageHeader from "@/components/ui/QuietPageHeader";
import NewPlanFlow, { type NewPlanResult } from "@/components/plans/NewPlanFlow";
import { createClient } from "@/lib/supabase/client";
import type { Json } from "@/lib/types/database";
import {
  READING_PLAN_PRESETS,
  WEEKDAYS,
  chapterKey,
  isPresetPlanId,
  parseSharedPlan,
  resolveTrackSequence,
  type ChapterRef,
  type CustomScheduleSlot,
} from "@/lib/plans/reading-plans";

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

function countCompleted(
  sequence: ChapterRef[],
  completedKeys: Set<string>
): number {
  let count = 0;
  for (const ch of sequence) {
    if (completedKeys.has(chapterKey(ch.book, ch.chapter))) {
      count++;
    }
  }
  return count;
}

export default function PlansPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [planId, setPlanId] = useState<"nt-90" | "gospels-psalms">("nt-90");
  const [completedKeys, setCompletedKeys] = useState<Set<string>>(new Set());
  const [customSchedules, setCustomSchedules] = useState<CustomScheduleRow[]>(
    []
  );
  const [circlePlans, setCirclePlans] = useState<CirclePlanRow[]>([]);

  const [newPlanOpen, setNewPlanOpen] = useState(false);
  const [activeDetailsOpen, setActiveDetailsOpen] = useState(false);
  const [expandedPlanIds, setExpandedPlanIds] = useState<Set<string>>(
    () => new Set()
  );
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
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
      router.push("/login");
      return;
    }
    setUserId(user.id);

    const saved =
      typeof window !== "undefined"
        ? localStorage.getItem("selected_reading_plan")
        : null;
    if (saved === "nt-90" || saved === "gospels-psalms") {
      setPlanId(saved);
    }

    const [
      { data: rows },
      { data: schedRows },
      { data: memberRows },
      { data: profileRow },
    ] = await Promise.all([
      supabase
        .from("reading_progress")
        .select("book, chapter")
        .eq("user_id", user.id),
      supabase
        .from("custom_schedules")
        .select("id, title, rest_days, schedule_items, is_active")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("circle_members")
        .select("circles ( id, name, shared_plan_id )")
        .eq("user_id", user.id),
      supabase
        .from("profiles")
        .select("active_plan_id")
        .eq("id", user.id)
        .maybeSingle(),
    ]);

    if (isPresetPlanId(profileRow?.active_plan_id)) {
      setPlanId(profileRow.active_plan_id);
      if (typeof window !== "undefined") {
        localStorage.setItem("selected_reading_plan", profileRow.active_plan_id);
      }
    }

    const set = new Set<string>();
    for (const r of rows || []) {
      set.add(chapterKey(r.book, r.chapter));
    }
    setCompletedKeys(set);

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

  async function selectPresetPlan(id: "nt-90" | "gospels-psalms") {
    setPlanId(id);
    if (typeof window !== "undefined") {
      localStorage.setItem("selected_reading_plan", id);
    }
    if (userId) {
      const supabase = createClient();
      await Promise.all([
        supabase
          .from("profiles")
          .update({ active_plan_id: id })
          .eq("id", userId),
        supabase
          .from("custom_schedules")
          .update({ is_active: false })
          .eq("user_id", userId),
      ]);
      await loadPlans();
    }
    setOpenMenuId(null);
    showToast("Reading plan updated.");
  }

  async function handleNewPlanComplete(result: NewPlanResult) {
    if (!userId) return;
    setSaving(true);
    try {
      if (result.kind === "preset" && result.presetId) {
        await selectPresetPlan(result.presetId);
        setNewPlanOpen(false);
        return;
      }

      const supabase = createClient();
      const { error: deactivateErr } = await supabase
        .from("custom_schedules")
        .update({ is_active: false })
        .eq("user_id", userId);

      if (deactivateErr) {
        showToast("Could not switch plans. Please try again.");
        return;
      }

      const items: CustomScheduleSlot[] = [
        {
          timeOfDay: "Morning",
          track: result.books.join(", "),
          chaptersPerDay: result.chaptersPerDay,
        },
      ];

      const { error } = await supabase.from("custom_schedules").insert({
        user_id: userId,
        title: result.title,
        rest_days: result.restDays,
        schedule_items: items as unknown as Json,
        is_active: true,
      });

      if (error) {
        showToast("Could not save your new plan. Please try again.");
        await loadPlans();
        return;
      }

      setNewPlanOpen(false);
      await loadPlans();
      showToast(`"${result.title}" activated.`);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActiveRestDay(day: number) {
    if (!activeCustom) return;
    const prevRest = activeCustom.rest_days;
    const nextRest = prevRest.includes(day)
      ? prevRest.filter((d) => d !== day)
      : [...prevRest, day];

    setCustomSchedules((prev) =>
      prev.map((s) =>
        s.id === activeCustom.id ? { ...s, rest_days: nextRest } : s
      )
    );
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
  }

  async function handleActivateSchedule(id: string) {
    if (!userId) return;
    const supabase = createClient();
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
      .eq("id", id);
    if (activateErr) {
      showToast("Could not activate the selected plan. Please try again.");
      await loadPlans();
      return;
    }
    setOpenMenuId(null);
    await loadPlans();
    showToast("Reading plan switched.");
  }

  async function handleLeaveCustomSchedule(id: string) {
    if (!userId) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("custom_schedules")
      .update({ is_active: false })
      .eq("id", id);
    if (error) {
      showToast("Could not switch back to preset plan.");
      return;
    }
    setOpenMenuId(null);
    await loadPlans();
    showToast("Switched back to preset plan.");
  }

  async function handleDeleteSchedule(id: string) {
    const supabase = createClient();
    const { error } = await supabase.from("custom_schedules").delete().eq("id", id);
    if (error) {
      showToast("Could not delete reading plan. Please try again.");
      return;
    }
    setOpenMenuId(null);
    await loadPlans();
    showToast("Reading plan deleted.");
  }

  async function handleSyncCirclePlan(circle: CirclePlanRow) {
    if (!userId || !circle.shared_plan_id) return;
    const parsed = parseSharedPlan(circle.shared_plan_id);
    if (!parsed) return;

    setSyncingCircleId(circle.id);
    try {
      if (parsed.kind === "preset") {
        await selectPresetPlan(parsed.preset.id);
      } else {
        const supabase = createClient();
        const { error: deactivateErr } = await supabase
          .from("custom_schedules")
          .update({ is_active: false })
          .eq("user_id", userId);
        if (deactivateErr) {
          showToast("Could not sync Circle plan. Please try again.");
          return;
        }

        const items: CustomScheduleSlot[] = [
          {
            timeOfDay: "Morning",
            track: parsed.custom.books.join(", "),
            chaptersPerDay: parsed.custom.chaptersPerDay,
          },
        ];

        const { error: insertErr } = await supabase
          .from("custom_schedules")
          .insert({
            user_id: userId,
            title: parsed.custom.title,
            rest_days: parsed.custom.restDays,
            schedule_items: items as unknown as Json,
            is_active: true,
          });
        if (insertErr) {
          showToast("Could not sync Circle plan. Please try again.");
          await loadPlans();
          return;
        }
        await loadPlans();
        showToast(`Synced to "${parsed.custom.title}".`);
      }
    } finally {
      setSyncingCircleId(null);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9F6] dark:bg-[#141413]">
        <Loader2 className="w-6 h-6 animate-spin text-[#4A6B5D] dark:text-[#7C9A82]" />
      </div>
    );
  }

  const activeSequence = activeCustom
    ? getScheduleSequence(activeCustom.schedule_items)
    : activePreset.sequence;
  const activeDone = countCompleted(activeSequence, completedKeys);
  const activeTotal = activeSequence.length;
  const activePct =
    activeTotal > 0 ? Math.round((activeDone / activeTotal) * 100) : 0;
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
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                aria-expanded={activeDetailsOpen}
                onClick={() => setActiveDetailsOpen((v) => !v)}
                className="flex items-center gap-2 min-w-0 text-left cursor-pointer group"
              >
                <BookOpen className="w-4 h-4 text-[#4A6B5D] dark:text-[#7C9A82] shrink-0" />
                <h3 className="font-editorial text-lg font-semibold text-[#1F2937] dark:text-[#F3F2EE] truncate">
                  {activeCustom ? activeCustom.title : activePreset.title}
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

                {activeCustom && (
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
                        className="absolute right-0 mt-1.5 w-44 rounded-xl border border-[#E6E1D6] dark:border-[#2C2C28] bg-white dark:bg-[#1C1C1A] shadow-lg py-1 z-20"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => handleLeaveCustomSchedule(activeCustom.id)}
                          className="w-full text-left px-3 py-2 text-xs text-[#1F2937] dark:text-[#F3F2EE] hover:bg-[#F4F1EA] dark:hover:bg-[#262623] transition-colors cursor-pointer"
                        >
                          Switch to preset
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => handleDeleteSchedule(activeCustom.id)}
                          className="w-full text-left px-3 py-2 text-xs text-red-600 dark:text-red-400 hover:bg-[#F4F1EA] dark:hover:bg-[#262623] transition-colors cursor-pointer flex items-center gap-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete plan</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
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
                      {sched.is_active ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EBF1EE] dark:bg-[#202923] text-[11px] font-semibold text-[#4A6B5D] dark:text-[#7C9A82]">
                          <Check className="w-3 h-3" />
                          Active
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleActivateSchedule(sched.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#4A6B5D] hover:bg-[#3D5A4E] dark:bg-[#63826A] dark:hover:bg-[#7C9A82] text-white text-xs font-medium transition-colors cursor-pointer shrink-0"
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
              const isCurrent = !activeCustom && planId === preset.id;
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
                        onClick={() => selectPresetPlan(preset.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#4A6B5D] hover:bg-[#3D5A4E] dark:bg-[#63826A] dark:hover:bg-[#7C9A82] text-white text-xs font-medium transition-colors cursor-pointer shrink-0"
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
                const done = countCompleted(seq, completedKeys);
                const pct =
                  seq.length > 0 ? Math.round((done / seq.length) * 100) : 0;
                const daily =
                  parsed.kind === "preset"
                    ? parsed.preset.dailyTargetCount
                    : parsed.custom.chaptersPerDay;
                const restLabels =
                  parsed.kind === "custom" && parsed.custom.restDays.length > 0
                    ? parsed.custom.restDays
                        .map(
                          (d) => WEEKDAYS.find((w) => w.day === d)?.short || ""
                        )
                        .filter(Boolean)
                        .join(", ")
                    : null;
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
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <NewPlanFlow
        open={newPlanOpen}
        mode="personal"
        saving={saving}
        initialPresetId={planId}
        onClose={() => setNewPlanOpen(false)}
        onComplete={handleNewPlanComplete}
      />
    </div>
  );
}
