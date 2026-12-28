"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Heart,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  buildRemembranceMosaic,
  getCompletedCirclePlanBooks,
  type RawAnsweredPrayerStone,
  type RawPersistedStone,
  type RawPrayerTimelineUpdate,
  type RemembranceStoneItem,
  type RemembranceStoneKind,
  type StoneToneVariant,
} from "@/lib/circle/remembrance";
import {
  parseSharedPlan,
  resolveUnifiedPlanSequence,
} from "@/lib/plans/reading-plans";
import { createClient } from "@/lib/supabase/client";
import type { CircleInfo, CircleMemberProfile } from "@/lib/types/circle";

interface CircleRemembranceViewProps {
  circle: CircleInfo;
  members: CircleMemberProfile[];
  currentUserId: string;
}

const TONE_CLASSES: Record<StoneToneVariant, string> = {
  "sage-1": "bg-[#6B8B7B] dark:bg-[#486355]",
  "sage-2": "bg-[#8EA99B] dark:bg-[#5D7B6B]",
  "sage-3": "bg-[#516F61] dark:bg-[#395044]",
  "gold-1": "bg-[#D6AE66] dark:bg-[#9B7839]",
  "gold-2": "bg-[#C2964B] dark:bg-[#82632D]",
  "clay-1": "bg-[#C88B74] dark:bg-[#8D5E4D]",
  "plum-1": "bg-[#947AA6] dark:bg-[#6B567A]",
  "plum-2": "bg-[#B09AC0] dark:bg-[#816A92]",
};

function kindLabel(kind: RemembranceStoneKind): string {
  if (kind === "answered") return "Answered Prayer";
  if (kind === "praise") return "Praise & Testimony";
  return "Book Finished Together";
}

function KindIcon({
  kind,
  className = "w-3.5 h-3.5",
}: {
  kind: RemembranceStoneKind;
  className?: string;
}) {
  if (kind === "answered") return <Heart className={className} />;
  if (kind === "praise") return <Sparkles className={className} />;
  return <BookOpen className={className} />;
}

export default function CircleRemembranceView({
  circle,
  members,
  currentUserId,
}: CircleRemembranceViewProps) {
  const [stones, setStones] = useState<RemembranceStoneItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | RemembranceStoneKind>("all");
  const [selectedStone, setSelectedStone] =
    useState<RemembranceStoneItem | null>(null);

  // Add stone modal
  const [addOpen, setAddOpen] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [bodyDraft, setBodyDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const memberNames = useMemo(
    () => new Map(members.map((m) => [m.user_id, m.display_name])),
    [members]
  );

  const loadStones = useCallback(async () => {
    const supabase = createClient();
    const [{ data: prayerRows }, { data: persistedRows }] = await Promise.all([
      supabase
        .from("prayer_requests")
        .select("id, user_id, content, created_at")
        .eq("circle_id", circle.id)
        .eq("is_answered", true)
        .order("created_at", { ascending: false })
        .limit(60),
      supabase
        .from("circle_remembrance_stones")
        .select("id, created_by, kind, title, body, milestone_key, created_at")
        .eq("circle_id", circle.id)
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

    let persistedList = (persistedRows || []) as RawPersistedStone[];

    // Auto-record any finished books from the Circle's active calendar-synced plan
    if (circle.shared_plan_id) {
      const parsed = parseSharedPlan(circle.shared_plan_id);
      if (parsed) {
        const sequence =
          parsed.kind === "preset"
            ? parsed.preset.sequence
            : resolveUnifiedPlanSequence({
                presetId: null,
                books: parsed.custom.books,
              });
        const restDays = parsed.kind === "custom" ? parsed.custom.restDays : [];
        const perDay =
          parsed.kind === "preset"
            ? parsed.preset.dailyTargetCount
            : parsed.custom.chaptersPerDay;
        const completedBooks = getCompletedCirclePlanBooks({
          sequence,
          chaptersPerDay: perDay,
          restDays,
          startDate: circle.shared_plan_start_date,
        });

        const existingKeys = new Set(
          persistedList
            .map((s) => s.milestone_key)
            .filter((k): k is string => Boolean(k))
        );
        const missingMilestones = completedBooks.filter(
          (m) => !existingKeys.has(m.milestoneKey)
        );

        if (missingMilestones.length > 0) {
          const planTitle =
            parsed.kind === "preset" ? parsed.preset.title : parsed.custom.title;
          const inserted: RawPersistedStone[] = [];
          for (const m of missingMilestones) {
            const { data: row } = await supabase
              .from("circle_remembrance_stones")
              .insert({
                circle_id: circle.id,
                created_by: currentUserId,
                kind: "milestone",
                title: m.book,
                body: `Finished all ${m.chapterCount} ${m.chapterCount === 1 ? "chapter" : "chapters"} of ${m.book} together in ${planTitle}.`,
                milestone_key: m.milestoneKey,
              })
              .select(
                "id, created_by, kind, title, body, milestone_key, created_at"
              )
              .maybeSingle();
            if (row) {
              inserted.push(row as RawPersistedStone);
            }
          }
          if (inserted.length > 0) {
            persistedList = [...inserted, ...persistedList];
          }
        }
      }
    }

    // Fetch full prayer update chains (updates + answered praise notes) for answered prayers
    const prayers = prayerRows || [];
    const prayerIds = prayers.map((p) => p.id);
    const updatesByPrayer = new Map<string, RawPrayerTimelineUpdate[]>();

    if (prayerIds.length > 0) {
      const { data: updRows } = await supabase
        .from("prayer_updates")
        .select("id, prayer_id, kind, content, created_at")
        .in("prayer_id", prayerIds)
        .order("created_at", { ascending: true });

      for (const u of updRows || []) {
        const list = updatesByPrayer.get(u.prayer_id) ?? [];
        list.push({
          id: u.id,
          kind: u.kind === "answered" ? "answered" : "update",
          content: u.content,
          created_at: u.created_at,
        });
        updatesByPrayer.set(u.prayer_id, list);
      }
    }

    const answeredStones: RawAnsweredPrayerStone[] = prayers.map((p) => {
      const chain = updatesByPrayer.get(p.id) ?? [];
      const latestAnswered = [...chain]
        .reverse()
        .find((u) => u.kind === "answered");
      return {
        id: p.id,
        user_id: p.user_id,
        content: p.content,
        praiseNote: latestAnswered?.content ?? null,
        created_at: p.created_at,
        answeredAt: latestAnswered?.created_at ?? p.created_at,
        updates: chain,
      };
    });

    const mosaic = buildRemembranceMosaic({
      answeredPrayers: answeredStones,
      persistedStones: persistedList,
      memberNames,
      circleName: circle.name,
      currentUserId,
    });

    setStones(mosaic);
    setLoading(false);
  }, [
    circle.id,
    circle.name,
    circle.shared_plan_id,
    circle.shared_plan_start_date,
    currentUserId,
    memberNames,
  ]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadStones();
    });
    return () => {
      active = false;
    };
  }, [loadStones]);

  useEffect(() => {
    if (!selectedStone && !addOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (selectedStone) setSelectedStone(null);
        else if (addOpen && !saving) setAddOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedStone, addOpen, saving]);

  async function handleAddStone(e: React.FormEvent) {
    e.preventDefault();
    const title = titleDraft.trim();
    const body = bodyDraft.trim();
    if (!title || !body) {
      setError("Please add a short title and reflection.");
      return;
    }

    setSaving(true);
    setError(null);
    const supabase = createClient();
    const { error: insError } = await supabase
      .from("circle_remembrance_stones")
      .insert({
        circle_id: circle.id,
        created_by: currentUserId,
        kind: "praise",
        title,
        body,
      });

    setSaving(false);
    if (insError) {
      setError(insError.message);
      return;
    }

    setTitleDraft("");
    setBodyDraft("");
    setAddOpen(false);
    void loadStones();
  }

  async function handleDeleteStone(stone: RemembranceStoneItem) {
    if (!stone.persistedId || !stone.canDelete || deletingId) return;
    setDeletingId(stone.persistedId);
    const supabase = createClient();
    const { error: delError } = await supabase
      .from("circle_remembrance_stones")
      .delete()
      .eq("id", stone.persistedId);

    setDeletingId(null);
    if (!delError) {
      setStones((prev) => prev.filter((s) => s.id !== stone.id));
      setSelectedStone(null);
    }
  }

  const filteredStones = useMemo(
    () => (filter === "all" ? stones : stones.filter((s) => s.kind === filter)),
    [stones, filter]
  );

  const filterOptions: Array<{
    id: "all" | RemembranceStoneKind;
    label: string;
    dotClass?: string;
  }> = [
    { id: "all", label: `All (${stones.length})` },
    { id: "answered", label: "Answered", dotClass: "bg-[#6B8B7B]" },
    { id: "praise", label: "Praise", dotClass: "bg-[#D6AE66]" },
    { id: "milestone", label: "Books", dotClass: "bg-[#947AA6]" },
  ];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#4A6B5D] dark:text-[#7C9A82]">
            1 Samuel 7:12
          </span>
          <h2 className="font-editorial text-xl font-medium text-[#1F2937] dark:text-[#F3F2EE] leading-tight mt-0.5">
            Stones of Remembrance
          </h2>
        </div>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setAddOpen(true);
          }}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#4A6B5D] hover:bg-[#3D5A4E] dark:bg-[#63826A] dark:hover:bg-[#7C9A82] text-white text-xs font-medium shrink-0 transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add</span>
        </button>
      </div>

      {/* Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
        {filterOptions.map((opt) => {
          const active = filter === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilter(opt.id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors shrink-0 cursor-pointer ${
                active
                  ? "bg-[#EBF1EE] dark:bg-[#1E2822] text-[#4A6B5D] dark:text-[#7C9A82] border-[#CFE0D6] dark:border-[#2F4035]"
                  : "bg-white dark:bg-[#1C1C1A] text-[#6B7280] dark:text-[#A1A19A] border-[#E6E1D6] dark:border-[#2C2C28]"
              }`}
            >
              {opt.dotClass && (
                <span className={`w-2 h-2 rounded-full ${opt.dotClass}`} />
              )}
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>

      {/* Whisper Tiles Mosaic */}
      {loading ? (
        <div className="grid grid-cols-3 auto-rows-[82px] gap-2">
          <div className="col-span-2 row-span-2 rounded-2xl bg-[#F4F1EA] dark:bg-[#232320] animate-pulse" />
          <div className="rounded-2xl bg-[#F4F1EA] dark:bg-[#232320] animate-pulse" />
          <div className="rounded-2xl bg-[#F4F1EA] dark:bg-[#232320] animate-pulse" />
        </div>
      ) : filteredStones.length === 0 ? (
        <div className="bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-2xl p-6 text-center space-y-3">
          <p className="text-xs text-[#6B7280] dark:text-[#A1A19A]">
            Answered prayers, praise notes, and finished books gather here.
          </p>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setAddOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EBF1EE] dark:bg-[#1E2822] border border-[#CFE0D6] dark:border-[#2F4035] text-xs font-medium text-[#3D5A4E] dark:text-[#7C9A82] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add stone</span>
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 auto-rows-[84px] gap-2 grid-flow-dense">
            {filteredStones.map((stone) => {
              const isSelected = selectedStone?.id === stone.id;
              return (
                <button
                  key={stone.id}
                  type="button"
                  onClick={() => setSelectedStone(stone)}
                  className={`relative overflow-hidden ${stone.spanClass} ${TONE_CLASSES[stone.tone]} rounded-2xl p-3 flex flex-col justify-between text-left text-[#FAF9F6] transition-transform duration-150 hover:scale-[1.02] cursor-pointer ${
                    isSelected
                      ? "ring-2 ring-[#4A6B5D] dark:ring-[#7C9A82] ring-offset-2 ring-offset-[#FAF9F6] dark:ring-offset-[#141413]"
                      : ""
                  }`}
                  style={{
                    backgroundImage:
                      "linear-gradient(145deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0) 55%, rgba(0,0,0,0.08) 100%)",
                  }}
                >
                  <div className="flex items-center justify-between w-full text-[#FAF9F6]/80">
                    <KindIcon kind={stone.kind} className="w-3.5 h-3.5" />
                    <span className="text-[10px] font-medium">
                      {stone.dateLabel}
                    </span>
                  </div>
                  <span className="font-editorial text-[13px] font-medium leading-tight line-clamp-2 text-[#FAF9F6]">
                    {stone.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="text-center text-[11px] text-[#6B7280] dark:text-[#A1A19A] pt-1">
            Tap any stone to read the memory
          </p>
        </>
      )}

      {/* Floating Memory Bubble */}
      {selectedStone && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedStone.title}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedStone(null);
          }}
          className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-5"
        >
          <div className="w-full max-w-sm max-h-[82vh] overflow-y-auto bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-[24px] p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`w-3 h-3 rounded-full shrink-0 ${TONE_CLASSES[selectedStone.tone]}`}
                />
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A19A]">
                  {kindLabel(selectedStone.kind)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStone(null)}
                className="text-xs px-2.5 py-1 rounded-full bg-[#F4F1EA] dark:bg-[#262623] text-[#6B7280] dark:text-[#A1A19A] font-medium cursor-pointer"
              >
                Done
              </button>
            </div>

            <h3 className="font-editorial text-xl font-medium text-[#1F2937] dark:text-[#F3F2EE] leading-snug">
              {selectedStone.title}
            </h3>

            {selectedStone.kind === "answered" && selectedStone.originalRequest ? (
              <div className="space-y-3 pt-0.5">
                <div className="ml-1.5 pl-3.5 border-l-2 border-[#CFE0D6] dark:border-[#36493C] space-y-3">
                  {/* Original Prayer Request */}
                  <div className="relative">
                    <span className="absolute -left-[19px] top-1 w-2 h-2 rounded-full bg-[#9CB3A4] dark:bg-[#526B59]" />
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A19A]">
                      Prayer Request
                      {selectedStone.originalDateLabel
                        ? ` · ${selectedStone.originalDateLabel}`
                        : ""}
                    </span>
                    <p className="text-xs leading-relaxed text-[#1F2937] dark:text-[#E5E4DF] whitespace-pre-wrap mt-0.5">
                      {selectedStone.originalRequest}
                    </p>
                  </div>

                  {/* Full Updates + Answered Praise Chain */}
                  {selectedStone.timeline.map((entry) => (
                    <div key={entry.id} className="relative">
                      <span
                        className={`absolute -left-[19px] top-1 w-2 h-2 rounded-full ${
                          entry.kind === "answered"
                            ? "bg-[#4A6B5D] dark:bg-[#7C9A82]"
                            : "bg-[#9CB3A4] dark:bg-[#526B59]"
                        }`}
                      />
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#4A6B5D] dark:text-[#8FB096]">
                        {entry.kind === "answered" ? "Answered" : "Update"}
                        {entry.dateLabel ? (
                          <span className="font-normal normal-case text-[#6B7280] dark:text-[#A1A19A]">
                            {" "}
                            · {entry.dateLabel}
                          </span>
                        ) : null}
                      </span>
                      <p className="text-xs leading-relaxed text-[#1F2937] dark:text-[#E5E4DF] whitespace-pre-wrap mt-0.5">
                        {entry.content}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs leading-relaxed text-[#1F2937] dark:text-[#E5E4DF] whitespace-pre-wrap">
                {selectedStone.body}
              </p>
            )}

            <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-[#6B7280] dark:text-[#A1A19A]">
              <span>
                {selectedStone.kind === "milestone"
                  ? selectedStone.authorName
                  : `Shared by ${selectedStone.authorName}`}
              </span>
              <div className="flex items-center gap-3">
                <span>{selectedStone.fullDateLabel}</span>
                {selectedStone.canDelete && (
                  <button
                    type="button"
                    disabled={deletingId === selectedStone.persistedId}
                    onClick={() => void handleDeleteStone(selectedStone)}
                    aria-label="Delete stone"
                    className="text-[#6B7280] hover:text-red-600 dark:hover:text-red-400 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Stone Modal */}
      {addOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add a Stone of Remembrance"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) setAddOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleAddStone}
            className="w-full max-w-md bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-2xl p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-editorial text-lg font-medium text-[#1F2937] dark:text-[#F3F2EE]">
                Add a Stone of Remembrance
              </h3>
              <button
                type="button"
                disabled={saving}
                onClick={() => setAddOpen(false)}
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

            <label className="block space-y-1">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A19A]">
                Short Title
              </span>
              <input
                type="text"
                required
                maxLength={80}
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                placeholder="e.g., Peace during finals week"
                className="w-full px-3 py-2 rounded-xl border border-[#E6E1D6] dark:border-[#2C2C28] bg-[#FAF9F6] dark:bg-[#141413] text-xs text-[#1F2937] dark:text-[#F3F2EE]"
              />
            </label>

            <label className="block space-y-1">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A19A]">
                Praise or Testimony
              </span>
              <textarea
                required
                rows={4}
                maxLength={600}
                value={bodyDraft}
                onChange={(e) => setBodyDraft(e.target.value)}
                placeholder="Share a moment of God's faithfulness your circle can look back on..."
                className="w-full px-3 py-2 rounded-xl border border-[#E6E1D6] dark:border-[#2C2C28] bg-[#FAF9F6] dark:bg-[#141413] text-xs text-[#1F2937] dark:text-[#F3F2EE] resize-none"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={saving}
                onClick={() => setAddOpen(false)}
                className="px-3.5 py-2 rounded-xl border border-[#E6E1D6] dark:border-[#2C2C28] text-xs font-medium text-[#1F2937] dark:text-[#F3F2EE] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !titleDraft.trim() || !bodyDraft.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4A6B5D] hover:bg-[#3D5A4E] dark:bg-[#63826A] dark:hover:bg-[#7C9A82] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{saving ? "Adding..." : "Add Stone"}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
