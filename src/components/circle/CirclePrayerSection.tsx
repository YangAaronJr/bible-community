"use client";

import { useEffect, useState, useCallback } from "react";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Heart,
  Loader2,
  MessageSquarePlus,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { getInitials } from "@/components/ui/Navbar";
import ConcludedPrayerPrompt from "@/components/circle/ConcludedPrayerPrompt";
import {
  computePrayerExpiresAt,
  formatPrayerWindowLabel,
  isPrayerExpired,
  partitionPrayers,
  type PrayerDurationPreset,
} from "@/lib/circle/prayer-timeline";
import { triggerEventPush } from "@/lib/notifications/push-client";
import { createClient } from "@/lib/supabase/client";
import type { CircleInfo, CircleMemberProfile } from "@/lib/types/circle";

let prayerLoadSeq = 0;
let activePrayerLoadId = 0;

interface PrayerRequestRow {
  id: string;
  circle_id: string;
  user_id: string;
  content: string;
  is_answered: boolean;
  expires_at: string | null;
  created_at: string;
}

interface PrayerUpdateRow {
  id: string;
  prayer_id: string;
  user_id: string;
  kind: "update" | "answered";
  content: string;
  created_at: string;
}

interface PrayerResponseRow {
  prayer_id: string;
  user_id: string;
}

interface CirclePrayerSectionProps {
  circle: CircleInfo;
  members: CircleMemberProfile[];
  currentUserId: string;
  onSelectMember?: (member: CircleMemberProfile) => void;
  onOpenStones?: () => void;
}

function formatPrayerTime(iso: string): string {
  return new Date(iso).toLocaleDateString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function CirclePrayerSection({
  circle,
  members,
  currentUserId,
  onSelectMember,
  onOpenStones,
}: CirclePrayerSectionProps) {
  const [requests, setRequests] = useState<PrayerRequestRow[]>([]);
  const [responsesByPrayer, setResponsesByPrayer] = useState<
    Map<string, Set<string>>
  >(new Map());
  const [updatesByPrayer, setUpdatesByPrayer] = useState<
    Map<string, PrayerUpdateRow[]>
  >(new Map());
  const [loading, setLoading] = useState(true);
  const [newContent, setNewContent] = useState("");
  const [durationPreset, setDurationPreset] =
    useState<PrayerDurationPreset>("14d");
  const [customEndDate, setCustomEndDate] = useState("");
  const [posting, setPosting] = useState(false);
  const [busyPrayerId, setBusyPrayerId] = useState<string | null>(null);
  const [activeUpdatePrayerId, setActiveUpdatePrayerId] = useState<
    string | null
  >(null);
  const [updateDraft, setUpdateDraft] = useState("");
  const [postingUpdate, setPostingUpdate] = useState(false);
  const [answeringPrayerId, setAnsweringPrayerId] = useState<string | null>(
    null
  );
  const [answerNoteDraft, setAnswerNoteDraft] = useState("");
  const [showPastSection, setShowPastSection] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const memberMap = new Map(members.map((m) => [m.user_id, m]));

  const loadPrayers = useCallback(async () => {
    const reqId = ++prayerLoadSeq;
    activePrayerLoadId = reqId;
    const supabase = createClient();
    const { data: reqRows } = await supabase
      .from("prayer_requests")
      .select("id, circle_id, user_id, content, is_answered, expires_at, created_at")
      .eq("circle_id", circle.id)
      .order("is_answered", { ascending: true })
      .order("created_at", { ascending: false });

    if (reqId !== activePrayerLoadId) return;

    const list = (reqRows || []) as PrayerRequestRow[];
    setRequests(list);

    if (list.length > 0) {
      const prayerIds = list.map((r) => r.id);
      const [{ data: respRows }, { data: updateRows }] = await Promise.all([
        supabase
          .from("prayer_responses")
          .select("prayer_id, user_id")
          .in("prayer_id", prayerIds),
        supabase
          .from("prayer_updates")
          .select("id, prayer_id, user_id, kind, content, created_at")
          .in("prayer_id", prayerIds)
          .order("created_at", { ascending: true }),
      ]);

      if (reqId !== activePrayerLoadId) return;

      const map = new Map<string, Set<string>>();
      for (const row of (respRows || []) as PrayerResponseRow[]) {
        if (!map.has(row.prayer_id)) map.set(row.prayer_id, new Set());
        map.get(row.prayer_id)!.add(row.user_id);
      }
      setResponsesByPrayer(map);

      const uMap = new Map<string, PrayerUpdateRow[]>();
      for (const u of (updateRows || []) as PrayerUpdateRow[]) {
        const arr = uMap.get(u.prayer_id) || [];
        arr.push(u);
        uMap.set(u.prayer_id, arr);
      }
      setUpdatesByPrayer(uMap);
    } else {
      setResponsesByPrayer(new Map());
      setUpdatesByPrayer(new Map());
    }

    setLoading(false);
  }, [circle.id]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      setLoading(true);
      void loadPrayers();
    });
    return () => {
      active = false;
    };
  }, [loadPrayers]);

  // Live Supabase Realtime for prayer_requests & prayer_responses
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`circle-prayers-${circle.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "prayer_requests",
          filter: `circle_id=eq.${circle.id}`,
        },
        () => {
          loadPrayers();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "prayer_responses",
        },
        () => {
          loadPrayers();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "prayer_updates",
        },
        () => {
          loadPrayers();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [circle.id, loadPrayers]);

  async function handleCreatePrayer(e: React.FormEvent) {
    e.preventDefault();
    if (!newContent.trim()) return;
    if (durationPreset === "custom" && !customEndDate) {
      setError("Please choose an end date for your custom prayer window.");
      return;
    }
    setPosting(true);
    setError(null);

    const supabase = createClient();
    const trimmed = newContent.trim();
    const expiresAt = computePrayerExpiresAt(durationPreset, customEndDate);
    const { error: insertErr } = await supabase.from("prayer_requests").insert({
      circle_id: circle.id,
      user_id: currentUserId,
      content: trimmed,
      is_answered: false,
      expires_at: expiresAt,
    });

    setPosting(false);
    if (insertErr) {
      setError("Could not share prayer request. Please try again.");
      return;
    }
    triggerEventPush({
      eventType: "prayer_request",
      circleId: circle.id,
      preview: trimmed,
    });
    setNewContent("");
    setDurationPreset("14d");
    setCustomEndDate("");
    await loadPrayers();
  }

  async function handleTogglePraying(prayerId: string) {
    setBusyPrayerId(prayerId);
    setError(null);
    const supabase = createClient();
    const currentSet = responsesByPrayer.get(prayerId) || new Set<string>();
    const isPraying = currentSet.has(currentUserId);

    const { error: respErr } = isPraying
      ? await supabase
          .from("prayer_responses")
          .delete()
          .eq("prayer_id", prayerId)
          .eq("user_id", currentUserId)
      : await supabase.from("prayer_responses").insert({
          prayer_id: prayerId,
          user_id: currentUserId,
        });

    if (respErr) {
      setError("Could not update prayer response. Please try again.");
      setBusyPrayerId(null);
      return;
    }

    await loadPrayers();
    setBusyPrayerId(null);
  }

  async function handleToggleAnswered(req: PrayerRequestRow) {
    if (!req.is_answered) {
      setAnsweringPrayerId(req.id);
      setAnswerNoteDraft("");
      return;
    }
    setError(null);
    const supabase = createClient();
    const { error: updateErr } = await supabase
      .from("prayer_requests")
      .update({ is_answered: false })
      .eq("id", req.id);
    if (updateErr) {
      setError("Could not update prayer status. Please try again.");
      return;
    }
    await loadPrayers();
  }

  async function handleConfirmAnswered(req: PrayerRequestRow) {
    setPostingUpdate(true);
    setError(null);
    const supabase = createClient();
    const { error: updateErr } = await supabase
      .from("prayer_requests")
      .update({ is_answered: true })
      .eq("id", req.id);

    if (updateErr) {
      setPostingUpdate(false);
      setError("Could not mark prayer as answered. Please try again.");
      return;
    }

    const note = answerNoteDraft.trim();
    if (note) {
      const { error: noteErr } = await supabase.from("prayer_updates").insert({
        prayer_id: req.id,
        user_id: currentUserId,
        kind: "answered",
        content: note,
      });
      if (noteErr) {
        setPostingUpdate(false);
        setError(
          "Prayer marked answered, but your praise note could not be saved. You can post it as an update below."
        );
        await loadPrayers();
        return;
      }
      triggerEventPush({
        eventType: "prayer_update",
        circleId: circle.id,
        prayerId: req.id,
        preview: note,
      });
    }

    setPostingUpdate(false);
    setAnsweringPrayerId(null);
    setAnswerNoteDraft("");
    await loadPrayers();
  }

  async function handlePostUpdate(prayerId: string) {
    const trimmed = updateDraft.trim();
    if (!trimmed) return;
    setPostingUpdate(true);
    setError(null);

    const supabase = createClient();
    const { error: insertErr } = await supabase.from("prayer_updates").insert({
      prayer_id: prayerId,
      user_id: currentUserId,
      kind: "update",
      content: trimmed,
    });

    setPostingUpdate(false);
    if (insertErr) {
      setError("Could not post prayer update. Please try again.");
      return;
    }

    triggerEventPush({
      eventType: "prayer_update",
      circleId: circle.id,
      prayerId,
      preview: trimmed,
    });
    setActiveUpdatePrayerId(null);
    setUpdateDraft("");
    await loadPrayers();
  }

  async function handleDeleteUpdate(updateId: string) {
    setError(null);
    const supabase = createClient();
    const { error: delErr } = await supabase
      .from("prayer_updates")
      .delete()
      .eq("id", updateId);
    if (delErr) {
      setError("Could not delete prayer update. Please try again.");
      return;
    }
    await loadPrayers();
  }

  async function handleExtendPrayer(
    prayerId: string,
    preset: PrayerDurationPreset
  ) {
    setBusyPrayerId(prayerId);
    setError(null);
    const nextExpiresAt = computePrayerExpiresAt(preset);
    const supabase = createClient();
    const { error: updErr } = await supabase
      .from("prayer_requests")
      .update({ expires_at: nextExpiresAt })
      .eq("id", prayerId);
    setBusyPrayerId(null);
    if (updErr) {
      setError("Could not extend prayer window. Please try again.");
      return;
    }
    await loadPrayers();
  }

  async function handleDeletePrayer(id: string) {
    setError(null);
    const supabase = createClient();
    const { error: deleteErr } = await supabase
      .from("prayer_requests")
      .delete()
      .eq("id", id);
    if (deleteErr) {
      setError("Could not delete prayer request. Please try again.");
      return;
    }
    await loadPrayers();
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-xl border border-red-200 dark:border-[#4A2C2C] bg-red-50 dark:bg-[#2D1F1F] px-3.5 py-2.5 text-xs text-red-700 dark:text-[#E08A8A]">
          {error}
        </div>
      )}
      {/* Gentle Prayer Check-In for user's own concluded timed prayers */}
      <ConcludedPrayerPrompt
        prayers={requests}
        currentUserId={currentUserId}
        onUpdated={() => void loadPrayers()}
      />
      {/* Compose Prayer Request */}
      <form
        onSubmit={handleCreatePrayer}
        className="bg-white border border-[#E6E1D6] rounded-2xl p-4 space-y-3 shadow-2xs"
      >
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#4A6B5D]">
            Share a Prayer Request
          </span>
          <span className="text-[11px] text-[#6B7280]">
            Private to {circle.name}
          </span>
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            required
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            placeholder="How can your circle pray for you this week?"
            className="flex-1 bg-[#FAF9F6] dark:bg-[#141413] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-xl px-3.5 py-2 text-xs text-[#1F2937] dark:text-[#F3F2EE] placeholder-[#6B7280] focus:outline-none focus:border-[#4A6B5D] dark:focus:border-[#7C9A82]"
          />
          <button
            type="submit"
            disabled={posting || !newContent.trim()}
            className="px-3.5 py-2 rounded-xl bg-[#4A6B5D] hover:bg-[#3D5A4E] dark:bg-[#63826A] dark:hover:bg-[#7C9A82] disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            {posting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>Share</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="inline-flex items-center gap-1 text-[11px] text-[#6B7280] dark:text-[#A1A19A] mr-1">
            <Clock className="w-3 h-3" />
            <span>Open for:</span>
          </span>
          {(
            [
              { id: "7d", label: "1 week" },
              { id: "14d", label: "2 weeks" },
              { id: "30d", label: "1 month" },
              { id: "ongoing", label: "Ongoing" },
              { id: "custom", label: "Custom" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setDurationPreset(opt.id)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                durationPreset === opt.id
                  ? "bg-[#4A6B5D] text-white dark:bg-[#63826A]"
                  : "bg-[#F4F1EA] dark:bg-[#141413] text-[#6B7280] dark:text-[#A1A19A] hover:text-[#1F2937] dark:hover:text-[#F3F2EE]"
              }`}
            >
              {opt.label}
            </button>
          ))}
          {durationPreset === "custom" && (
            <div className="inline-flex items-center gap-1.5 ml-1">
              <Calendar className="w-3 h-3 text-[#6B7280]" />
              <input
                type="date"
                required
                value={customEndDate}
                min={(() => {
                  const d = new Date();
                  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
                })()}
                onChange={(e) => setCustomEndDate(e.target.value)}
                aria-label="Custom prayer end date"
                className="px-2 py-1 rounded-lg border border-[#E6E1D6] dark:border-[#2C2C28] bg-[#FAF9F6] dark:bg-[#141413] text-[11px] text-[#1F2937] dark:text-[#F3F2EE]"
              />
            </div>
          )}
        </div>
      </form>

      {/* Prayer Requests List */}
      {loading ? (
        <div className="p-8 bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-2xl flex items-center justify-center text-xs text-[#6B7280] dark:text-[#A1A19A]">
          <Loader2 className="w-4 h-4 animate-spin mr-2" />
          Loading circle prayers...
        </div>
      ) : requests.length === 0 ? (
        <div className="p-6 bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-2xl text-center space-y-1">
          <p className="font-editorial text-base font-medium text-[#1F2937] dark:text-[#F3F2EE]">
            Carry One Another in Prayer
          </p>
          <p className="text-xs text-[#6B7280] dark:text-[#A1A19A]">
            No prayer requests shared yet. Post a request above so your circle
            can pray with you.
          </p>
        </div>
      ) : (
        (() => {
          const { active, past } = partitionPrayers(requests);
          const concluded = past.filter((p) => !p.is_answered);
          const answeredCount = past.length - concluded.length;

          const renderPrayerCard = (req: PrayerRequestRow) => {
            const author = memberMap.get(req.user_id);
            const authorName = author?.display_name || "Fellow Reader";
            const firstName = authorName.split(" ")[0];
            const isMine = req.user_id === currentUserId;
            const expired = isPrayerExpired(req.expires_at, req.is_answered);
            const windowLabel = formatPrayerWindowLabel(
              req.expires_at,
              req.is_answered
            );
            const updates = updatesByPrayer.get(req.id) || [];
            const responderIds = Array.from(
              responsesByPrayer.get(req.id) || []
            );
            const isPraying = responderIds.includes(currentUserId);
            const otherResponders = responderIds
              .filter((id) => id !== currentUserId)
              .map(
                (id) =>
                  memberMap.get(id)?.display_name.split(" ")[0] || "Friend"
              );

            const namesList = isPraying
              ? ["You", ...otherResponders]
              : otherResponders;
            const statusText =
              namesList.length > 0
                ? `${namesList.join(", ")} ${
                    isPraying || namesList.length > 1
                      ? "are praying"
                      : "is praying"
                  }`
                : isMine
                  ? "Shared with your circle"
                  : "Be the first to pray";

            return (
              <div
                key={req.id}
                className="rounded-2xl p-4 border bg-white dark:bg-[#1C1C1A] border-[#E6E1D6] dark:border-[#2C2C28] transition-colors"
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <button
                    type="button"
                    onClick={() => author && onSelectMember?.(author)}
                    className="flex flex-wrap items-center gap-2 text-left cursor-pointer"
                  >
                    <span className="w-7 h-7 rounded-full overflow-hidden bg-[#DDE6E1] text-[#4A6B5D] flex items-center justify-center text-[10px] font-semibold shrink-0">
                      {author?.avatar_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={author.avatar_url}
                          alt={authorName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        getInitials(authorName)
                      )}
                    </span>
                    <span className="text-xs font-semibold text-[#1F2937] dark:text-[#F3F2EE]">
                      {authorName}
                    </span>
                    {expired && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#F4F1EA] dark:bg-[#252522] text-[#6B7280] dark:text-[#A1A19A]">
                        Concluded
                      </span>
                    )}
                    {windowLabel && !expired && (
                      <span className="inline-flex items-center gap-1 text-[10px] text-[#6B7280] dark:text-[#A1A19A]">
                        <Clock className="w-2.5 h-2.5" />
                        {windowLabel}
                      </span>
                    )}
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10.5px] text-[#6B7280] dark:text-[#A1A19A]">
                      {formatPrayerTime(req.created_at)}
                    </span>
                    {isMine && (
                      <button
                        type="button"
                        onClick={() => handleDeletePrayer(req.id)}
                        title="Delete prayer request"
                        className="text-[#6B7280] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-[13.5px] leading-relaxed text-[#1F2937] dark:text-[#F3F2EE] mb-3 whitespace-pre-wrap">
                  {req.content}
                </p>

                {/* Prayer Timeline Updates */}
                {updates.length > 0 && (
                  <div className="ml-2 pl-3.5 border-l-2 border-[#CFE0D6] dark:border-[#36493C] space-y-2.5 mb-3">
                    {updates.map((upd) => (
                      <div key={upd.id} className="relative">
                        <span
                          className={`absolute -left-[19px] top-1 w-2 h-2 rounded-full ${
                            upd.kind === "answered"
                              ? "bg-[#4A6B5D] dark:bg-[#7C9A82]"
                              : "bg-[#9CB3A4] dark:bg-[#526B59]"
                          }`}
                        />
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#4A6B5D] dark:text-[#8FB096]">
                            {upd.kind === "answered" ? "Answered" : "Update"} ·{" "}
                            <span className="font-normal normal-case text-[#6B7280] dark:text-[#A1A19A]">
                              {formatPrayerTime(upd.created_at)}
                            </span>
                          </span>
                          {isMine && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteUpdate(upd.id)}
                              title="Delete update"
                              className="text-[#6B7280] hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                        <p className="text-xs leading-relaxed text-[#1F2937] dark:text-[#E5E4DF] whitespace-pre-wrap mt-0.5">
                          {upd.content}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Inline + Add Update form */}
                {isMine && activeUpdatePrayerId === req.id && (
                  <div className="mb-3 p-2.5 rounded-xl bg-white dark:bg-[#141413] border border-[#E6E1D6] dark:border-[#2C2C28] space-y-2">
                    <textarea
                      rows={2}
                      value={updateDraft}
                      onChange={(e) => setUpdateDraft(e.target.value)}
                      placeholder="Share a brief update for those praying..."
                      className="w-full bg-[#FAF9F6] dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-lg px-2.5 py-1.5 text-xs text-[#1F2937] dark:text-[#F3F2EE] focus:outline-none focus:border-[#4A6B5D]"
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveUpdatePrayerId(null);
                          setUpdateDraft("");
                        }}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-[#6B7280] hover:text-[#1F2937] dark:hover:text-[#F3F2EE] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={postingUpdate || !updateDraft.trim()}
                        onClick={() => void handlePostUpdate(req.id)}
                        className="px-3 py-1 rounded-lg bg-[#4A6B5D] hover:bg-[#3D5A4E] dark:bg-[#63826A] text-white text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        {postingUpdate ? "Posting..." : "Post Update"}
                      </button>
                    </div>
                  </div>
                )}

                {/* Inline Mark Answered + optional praise note */}
                {isMine && answeringPrayerId === req.id && (
                  <div className="mb-3 p-2.5 rounded-xl bg-white dark:bg-[#141413] border border-[#CFE0D6] dark:border-[#36493C] space-y-2">
                    <p className="text-[11px] font-medium text-[#1F2937] dark:text-[#F3F2EE]">
                      Mark as Answered (optional praise note)
                    </p>
                    <textarea
                      rows={2}
                      value={answerNoteDraft}
                      onChange={(e) => setAnswerNoteDraft(e.target.value)}
                      placeholder="Share how God answered (optional)..."
                      className="w-full bg-[#FAF9F6] dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-lg px-2.5 py-1.5 text-xs text-[#1F2937] dark:text-[#F3F2EE] focus:outline-none focus:border-[#4A6B5D]"
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setAnsweringPrayerId(null);
                          setAnswerNoteDraft("");
                        }}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-[#6B7280] hover:text-[#1F2937] dark:hover:text-[#F3F2EE] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={postingUpdate}
                        onClick={() => void handleConfirmAnswered(req)}
                        className="px-3 py-1 rounded-lg bg-[#4A6B5D] hover:bg-[#3D5A4E] dark:bg-[#63826A] text-white text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        {postingUpdate
                          ? "Saving..."
                          : answerNoteDraft.trim()
                            ? "Save & Mark Answered"
                            : "Mark Answered"}
                      </button>
                    </div>
                  </div>
                )}

                {/* Quick-extend controls for concluded prayers */}
                {isMine && expired && !req.is_answered && (
                  <div className="mb-3 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-[#6B7280] dark:text-[#A1A19A]">
                      Extend window:
                    </span>
                    {(
                      [
                        { id: "7d", label: "+1 week" },
                        { id: "14d", label: "+2 weeks" },
                        { id: "ongoing", label: "Make Ongoing" },
                      ] as const
                    ).map((ext) => (
                      <button
                        key={ext.id}
                        type="button"
                        disabled={busyPrayerId === req.id}
                        onClick={() => void handleExtendPrayer(req.id, ext.id)}
                        className="px-2 py-0.5 rounded-lg border border-[#E6E1D6] dark:border-[#2C2C28] bg-[#FAF9F6] dark:bg-[#141413] text-[10.5px] font-medium text-[#4A6B5D] dark:text-[#8FB096] hover:bg-[#EBF1EE] dark:hover:bg-[#202923] cursor-pointer"
                      >
                        {ext.label}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#F0ECE3] dark:border-[#2C2C28]">
                  <div className="flex flex-wrap items-center gap-2">
                    {!isMine && (
                      <button
                        type="button"
                        disabled={busyPrayerId === req.id}
                        onClick={() => handleTogglePraying(req.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                          isPraying
                            ? "bg-[#4A6B5D] text-white dark:bg-[#63826A]"
                            : "bg-[#EBF1EE] dark:bg-[#1E2822] border border-[#CFE0D6] dark:border-[#2F4035] text-[#3D5A4E] dark:text-[#8FB096] hover:bg-[#DDE6E1] dark:hover:bg-[#24322A]"
                        }`}
                      >
                        <Heart className="w-3.5 h-3.5" />
                        <span>
                          {isPraying ? "Praying for you" : `Pray for ${firstName}`}
                        </span>
                      </button>
                    )}

                    {isMine && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveUpdatePrayerId(
                              activeUpdatePrayerId === req.id ? null : req.id
                            );
                            setUpdateDraft("");
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#141413] border border-[#E6E1D6] dark:border-[#2C2C28] text-[11px] font-medium text-[#1F2937] dark:text-[#F3F2EE] hover:bg-[#F4F1EA] dark:hover:bg-[#252522] flex items-center gap-1 cursor-pointer"
                        >
                          <MessageSquarePlus className="w-3.5 h-3.5 text-[#4A6B5D] dark:text-[#8FB096]" />
                          <span>Update</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleAnswered(req)}
                          className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#141413] border border-[#E6E1D6] dark:border-[#2C2C28] text-[11px] font-medium text-[#1F2937] dark:text-[#F3F2EE] hover:bg-[#F4F1EA] dark:hover:bg-[#252522] flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#4A6B5D] dark:text-[#8FB096]" />
                          <span>
                            {req.is_answered ? "Reopen" : "Mark Answered"}
                          </span>
                        </button>
                      </>
                    )}
                  </div>

                  {/* Praying Members Avatars + Names (No vanity counters) */}
                  <div className="flex items-center gap-1.5 min-w-0">
                    {responderIds.length > 0 && (
                      <div className="flex -space-x-1.5 shrink-0">
                        {responderIds.slice(0, 4).map((uid) => {
                          const m = memberMap.get(uid);
                          const mName = m?.display_name || "Friend";
                          return (
                            <span
                              key={uid}
                              className="w-5 h-5 rounded-full overflow-hidden ring-1 ring-white dark:ring-[#1C1C1A] bg-[#DDE6E1] text-[#4A6B5D] flex items-center justify-center text-[8.5px] font-semibold"
                            >
                              {m?.avatar_url ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={m.avatar_url}
                                  alt={mName}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                getInitials(mName)
                              )}
                            </span>
                          );
                        })}
                      </div>
                    )}
                    <span className="text-[11px] text-[#4A6B5D] dark:text-[#8FB096] font-medium truncate">
                      {statusText}
                    </span>
                  </div>
                </div>
              </div>
            );
          };

          return (
            <div className="space-y-4">
              {active.length === 0 ? (
                <div className="p-5 bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-2xl text-center text-xs text-[#6B7280] dark:text-[#A1A19A]">
                  No active prayer requests right now.
                </div>
              ) : (
                <div className="space-y-3">{active.map(renderPrayerCard)}</div>
              )}

              {concluded.length > 0 && (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => setShowPastSection((prev) => !prev)}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#F4F1EA] dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] text-xs font-semibold text-[#6B7280] dark:text-[#A1A19A] hover:text-[#1F2937] dark:hover:text-[#F3F2EE] transition-colors cursor-pointer"
                  >
                    <span>Concluded ({concluded.length})</span>
                    {showPastSection ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>
                  {showPastSection && (
                    <div className="space-y-3">
                      {concluded.map(renderPrayerCard)}
                    </div>
                  )}
                </div>
              )}

              {answeredCount > 0 && onOpenStones && (
                <button
                  type="button"
                  onClick={onOpenStones}
                  className="w-full flex items-center justify-between gap-2 px-4 py-3 rounded-2xl bg-[#EBF1EE]/70 dark:bg-[#1E2822] border border-[#CFE0D6] dark:border-[#2F4035] text-xs font-medium text-[#3D5A4E] dark:text-[#7C9A82] hover:opacity-90 transition-opacity cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {answeredCount} answered{" "}
                      {answeredCount === 1 ? "prayer" : "prayers"} in Stones of
                      Remembrance
                    </span>
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              )}
            </div>
          );
        })()
      )}
    </div>
  );
}
