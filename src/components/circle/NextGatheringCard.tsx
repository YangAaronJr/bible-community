"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CalendarPlus,
  Check,
  Clock,
  ExternalLink,
  FileText,
  Heart,
  MapPin,
  Pencil,
  Repeat,
  Sparkles,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { getInitials } from "@/components/ui/Navbar";
import {
  computeNextOccurrenceIso,
  downloadGatheringIcs,
  formatGatheringDateTime,
  formatGatheringPassageLabel,
  formatRecurrenceLabel,
  isGatheringPast,
  normalizeMeetingUrl,
  toDatetimeLocalValue,
  type CircleGathering,
  type CircleGatheringRsvp,
  type GatheringRecurrence,
  type GatheringRsvpStatus,
} from "@/lib/circle/gatherings";
import { BIBLE_BOOKS } from "@/lib/plans/reading-plans";
import { createClient } from "@/lib/supabase/client";
import type { CircleMemberProfile } from "@/lib/types/circle";

interface CircleDocOption {
  id: string;
  title: string;
}

interface NextGatheringCardProps {
  circleId: string;
  circleName: string;
  members: CircleMemberProfile[];
  currentUserId: string;
  onOpenDocs?: () => void;
  onOpenPrayer?: () => void;
  onOpenStones?: () => void;
}

const DURATION_OPTIONS = [
  { value: 30, label: "30 min" },
  { value: 60, label: "1 hour" },
  { value: 90, label: "1.5 hours" },
  { value: 120, label: "2 hours" },
];

const RECURRENCE_OPTIONS: { value: GatheringRecurrence; label: string }[] = [
  { value: "none", label: "One-time" },
  { value: "weekly", label: "Weekly" },
  { value: "biweekly", label: "Bi-weekly" },
];

const RSVP_OPTIONS: { value: GatheringRsvpStatus; label: string }[] = [
  { value: "going", label: "Going" },
  { value: "maybe", label: "Maybe" },
  { value: "cant_make_it", label: "Can't make it" },
];

function defaultStartLocalValue(): string {
  const next = new Date();
  next.setDate(next.getDate() + 1);
  next.setHours(19, 0, 0, 0);
  return toDatetimeLocalValue(next.toISOString());
}

export default function NextGatheringCard({
  circleId,
  circleName,
  members,
  currentUserId,
  onOpenDocs,
  onOpenPrayer,
  onOpenStones,
}: NextGatheringCardProps) {
  const [gathering, setGathering] = useState<CircleGathering | null>(null);
  const [rsvps, setRsvps] = useState<CircleGatheringRsvp[]>([]);
  const [circleDocs, setCircleDocs] = useState<CircleDocOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [rsvpBusy, setRsvpBusy] = useState(false);
  const [rsvpError, setRsvpError] = useState<string | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("Weekly Study");
  const [startsAtLocal, setStartsAtLocal] = useState(defaultStartLocalValue);
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [location, setLocation] = useState("");
  const [meetingUrl, setMeetingUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [recurrence, setRecurrence] = useState<GatheringRecurrence>("none");
  const [passageBook, setPassageBook] = useState("");
  const [passageChapter, setPassageChapter] = useState(1);
  const [linkedDocId, setLinkedDocId] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.user_id, m])),
    [members]
  );

  const loadGathering = useCallback(
    async (isCancelled?: () => boolean) => {
      const supabase = createClient();
      const nowMs = Date.now();
      // Include a 12-hour lookback so in-progress gatherings (max 720m duration) are captured
      const lookbackIso = new Date(nowMs - 12 * 60 * 60 * 1000).toISOString();

      const [{ data: upcomingRows, error: upcomingError }, { data: docRows }] =
        await Promise.all([
          supabase
            .from("circle_gatherings")
            .select("*")
            .eq("circle_id", circleId)
            .gte("starts_at", lookbackIso)
            .order("starts_at", { ascending: true })
            .limit(10),
          supabase
            .from("circle_docs")
            .select("id, title")
            .eq("circle_id", circleId)
            .order("updated_at", { ascending: false })
            .limit(30),
        ]);

      if (isCancelled?.()) return;
      setCircleDocs((docRows as CircleDocOption[] | null) ?? []);

      let chosen: CircleGathering | null = null;
      if (!upcomingError && upcomingRows && upcomingRows.length > 0) {
        const activeUpcoming = (upcomingRows as CircleGathering[]).filter(
          (g) => !isGatheringPast(g.starts_at, g.duration_minutes, nowMs)
        );
        chosen = activeUpcoming[0] ?? null;
      }

      if (!chosen) {
        const { data: pastRows, error: pastError } = await supabase
          .from("circle_gatherings")
          .select("*")
          .eq("circle_id", circleId)
          .order("starts_at", { ascending: false })
          .limit(1);

        if (isCancelled?.()) return;
        if (!pastError && pastRows && pastRows.length > 0) {
          chosen = pastRows[0] as CircleGathering;
        }
      }

      if (!chosen) {
        setGathering(null);
        setRsvps([]);
        setLoading(false);
        return;
      }

      setGathering(chosen);

      const { data: rsvpRows } = await supabase
        .from("circle_gathering_rsvps")
        .select("*")
        .eq("gathering_id", chosen.id);

      if (isCancelled?.()) return;
      setRsvps((rsvpRows as CircleGatheringRsvp[] | null) ?? []);
      setLoading(false);
    },
    [circleId]
  );

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      void loadGathering(() => cancelled);
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [loadGathering]);

  useEffect(() => {
    if (!modalOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !saving && !deleting) {
        setModalOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [modalOpen, saving, deleting]);

  const myRsvp = useMemo(
    () => rsvps.find((r) => r.user_id === currentUserId)?.status ?? null,
    [rsvps, currentUserId]
  );

  const goingMembers = useMemo(() => {
    return rsvps
      .filter((r) => r.status === "going")
      .map((r) => memberMap.get(r.user_id))
      .filter((m): m is CircleMemberProfile => Boolean(m));
  }, [rsvps, memberMap]);

  const maybeMembers = useMemo(() => {
    return rsvps
      .filter((r) => r.status === "maybe")
      .map((r) => memberMap.get(r.user_id))
      .filter((m): m is CircleMemberProfile => Boolean(m));
  }, [rsvps, memberMap]);

  const openCreateModal = () => {
    setEditingId(null);
    setTitle("Weekly Study");
    setStartsAtLocal(defaultStartLocalValue());
    setDurationMinutes(60);
    setLocation("");
    setMeetingUrl("");
    setNotes("");
    setRecurrence("none");
    setPassageBook("");
    setPassageChapter(1);
    setLinkedDocId("");
    setError(null);
    setModalOpen(true);
  };

  const openEditModal = (g: CircleGathering) => {
    setEditingId(g.id);
    setTitle(g.title);
    setStartsAtLocal(toDatetimeLocalValue(g.starts_at));
    setDurationMinutes(g.duration_minutes);
    setLocation(g.location ?? "");
    setMeetingUrl(g.meeting_url ?? "");
    setNotes(g.notes ?? "");
    setRecurrence(g.recurrence);
    setPassageBook(g.passage_book ?? "");
    setPassageChapter(g.passage_chapter ?? 1);
    setLinkedDocId(g.linked_doc_id ?? "");
    setError(null);
    setModalOpen(true);
  };

  const openScheduleNextModal = (g: CircleGathering) => {
    const nextIso = computeNextOccurrenceIso(g.starts_at, g.recurrence);
    setEditingId(null);
    setTitle(g.title);
    setStartsAtLocal(toDatetimeLocalValue(nextIso));
    setDurationMinutes(g.duration_minutes);
    setLocation(g.location ?? "");
    setMeetingUrl(g.meeting_url ?? "");
    setNotes(g.notes ?? "");
    setRecurrence(g.recurrence);
    setPassageBook(g.passage_book ?? "");
    setPassageChapter(g.passage_chapter ?? 1);
    setLinkedDocId(g.linked_doc_id ?? "");
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError("Please add a title for the gathering.");
      return;
    }
    const parsedDate = new Date(startsAtLocal);
    if (!startsAtLocal || Number.isNaN(parsedDate.getTime())) {
      setError("Please choose a valid date and time.");
      return;
    }

    const rawUrl = meetingUrl.trim();
    const normalizedUrl = rawUrl ? normalizeMeetingUrl(rawUrl) : null;
    if (rawUrl && !normalizedUrl) {
      setError("Please enter a valid http:// or https:// video link.");
      return;
    }

    setSaving(true);
    setError(null);
    const supabase = createClient();

    const payload = {
      title: trimmedTitle,
      starts_at: parsedDate.toISOString(),
      duration_minutes: durationMinutes,
      location: location.trim() || null,
      meeting_url: normalizedUrl,
      notes: notes.trim() || null,
      recurrence,
      passage_book: passageBook || null,
      passage_chapter: passageBook ? Math.max(1, passageChapter) : null,
      linked_doc_id: linkedDocId || null,
      updated_at: new Date().toISOString(),
    };

    if (editingId) {
      const { error: updateError } = await supabase
        .from("circle_gatherings")
        .update(payload)
        .eq("id", editingId);

      if (updateError) {
        setError(updateError.message || "Could not update gathering.");
        setSaving(false);
        return;
      }
    } else {
      const { error: insertError } = await supabase
        .from("circle_gatherings")
        .insert({
          circle_id: circleId,
          created_by: currentUserId,
          ...payload,
        });

      if (insertError) {
        setError(insertError.message || "Could not save gathering.");
        setSaving(false);
        return;
      }
    }

    setSaving(false);
    setModalOpen(false);
    await loadGathering();
  };

  const handleDelete = async () => {
    if (!editingId) return;
    setDeleting(true);
    setError(null);
    const supabase = createClient();
    const { error: deleteError } = await supabase
      .from("circle_gatherings")
      .delete()
      .eq("id", editingId);

    if (deleteError) {
      setError(deleteError.message || "Could not remove gathering.");
      setDeleting(false);
      return;
    }

    setDeleting(false);
    setModalOpen(false);
    await loadGathering();
  };

  const handleRsvp = async (status: GatheringRsvpStatus) => {
    if (!gathering || rsvpBusy) return;
    setRsvpBusy(true);
    setRsvpError(null);
    const supabase = createClient();

    const prevRsvps = rsvps;
    const isClearing = myRsvp === status;

    if (isClearing) {
      setRsvps((curr) => curr.filter((r) => r.user_id !== currentUserId));
      const { error: delErr } = await supabase
        .from("circle_gathering_rsvps")
        .delete()
        .eq("gathering_id", gathering.id)
        .eq("user_id", currentUserId);
      if (delErr) {
        setRsvps(prevRsvps);
        setRsvpError("Couldn't update RSVP. Please try again.");
      }
    } else {
      const optimistic: CircleGatheringRsvp = {
        gathering_id: gathering.id,
        user_id: currentUserId,
        status,
        updated_at: new Date().toISOString(),
      };
      setRsvps((curr) => [
        ...curr.filter((r) => r.user_id !== currentUserId),
        optimistic,
      ]);
      const { error: upsertErr } = await supabase
        .from("circle_gathering_rsvps")
        .upsert(optimistic, { onConflict: "gathering_id,user_id" });
      if (upsertErr) {
        setRsvps(prevRsvps);
        setRsvpError("Couldn't save RSVP. Please try again.");
      }
    }

    setRsvpBusy(false);
  };

  const handleDownloadIcs = () => {
    if (!gathering) return;
    downloadGatheringIcs({
      id: gathering.id,
      title: gathering.title,
      startsAt: gathering.starts_at,
      durationMinutes: gathering.duration_minutes,
      location: gathering.location,
      meetingUrl: gathering.meeting_url,
      notes: gathering.notes,
      recurrence: gathering.recurrence,
      circleName,
    });
  };

  const past = gathering
    ? isGatheringPast(gathering.starts_at, gathering.duration_minutes)
    : false;
  const recurrenceLabel = gathering
    ? formatRecurrenceLabel(gathering.recurrence)
    : null;
  const safeMeetingUrl = gathering
    ? normalizeMeetingUrl(gathering.meeting_url)
    : null;
  const passageLabel = gathering
    ? formatGatheringPassageLabel(
        gathering.passage_book,
        gathering.passage_chapter
      )
    : null;
  const linkedDoc = gathering?.linked_doc_id
    ? circleDocs.find((d) => d.id === gathering.linked_doc_id) ?? null
    : null;
  const selectedBookMeta = passageBook
    ? BIBLE_BOOKS.find((b) => b.name === passageBook) ?? null
    : null;

  return (
    <>
      <section className="bg-white border border-[#E6E1D6] rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#4A6B5D]">
              <Calendar className="w-3.5 h-3.5" />
              <span>Next Gathering</span>
            </span>
            {recurrenceLabel && !past && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F4F1EA] text-[10px] font-medium text-[#6B7280]">
                <Repeat className="w-2.5 h-2.5" />
                <span>{recurrenceLabel}</span>
              </span>
            )}
            {past && (
              <span className="px-2 py-0.5 rounded-full bg-[#F4F1EA] text-[10px] font-medium text-[#6B7280]">
                Passed
              </span>
            )}
          </div>
          {gathering && (
            <button
              type="button"
              onClick={() => openEditModal(gathering)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6B7280] hover:text-[#1F2937] transition-colors cursor-pointer"
              aria-label="Edit gathering"
            >
              <Pencil className="w-3 h-3" />
              <span>Edit</span>
            </button>
          )}
        </div>

        {loading ? (
          <div className="h-9 rounded-xl bg-[#F4F1EA] animate-pulse" />
        ) : !gathering ? (
          <div className="flex items-center justify-between gap-3 pt-0.5">
            <p className="text-xs text-[#6B7280]">
              No gathering scheduled yet.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="text-xs font-semibold text-[#4A6B5D] hover:opacity-80 shrink-0 cursor-pointer"
            >
              Schedule →
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1">
              <p className="font-editorial text-xl font-medium text-[#1F2937] leading-snug">
                {gathering.title}
              </p>
              <p className="inline-flex items-center gap-1.5 text-xs text-[#6B7280]">
                <Clock className="w-3.5 h-3.5 shrink-0 text-[#4A6B5D]" />
                <span>
                  {formatGatheringDateTime(
                    gathering.starts_at,
                    gathering.duration_minutes
                  )}
                </span>
              </p>

              {(gathering.location || safeMeetingUrl) && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-xs text-[#6B7280]">
                  {gathering.location && (
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <MapPin className="w-3.5 h-3.5 shrink-0 text-[#6B7280]" />
                      <span className="truncate">{gathering.location}</span>
                    </span>
                  )}
                  {safeMeetingUrl && (
                    <a
                      href={safeMeetingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[#4A6B5D] hover:underline"
                    >
                      <Video className="w-3.5 h-3.5 shrink-0" />
                      <span>Join video</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              )}

              {gathering.notes && (
                <p className="text-xs text-[#6B7280] leading-relaxed pt-1 whitespace-pre-wrap">
                  {gathering.notes}
                </p>
              )}

              {(passageLabel || linkedDoc) && (
                <div className="flex flex-wrap items-center gap-2 pt-1.5">
                  {passageLabel && gathering.passage_book && (
                    <Link
                      href={`/reader?book=${encodeURIComponent(gathering.passage_book)}&chapter=${gathering.passage_chapter ?? 1}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#EBF1EE] dark:bg-[#1E2822] border border-[#CFE0D6] dark:border-[#2F4035] text-[11px] font-medium text-[#3D5A4E] dark:text-[#7C9A82] hover:opacity-85 transition-opacity"
                    >
                      <BookOpen className="w-3 h-3 shrink-0" />
                      <span>{passageLabel}</span>
                      <ArrowRight className="w-3 h-3 shrink-0" />
                    </Link>
                  )}
                  {linkedDoc && onOpenDocs && (
                    <button
                      type="button"
                      onClick={onOpenDocs}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#F4F1EA] dark:bg-[#232320] border border-[#E6E1D6] dark:border-[#2C2C28] text-[11px] font-medium text-[#1F2937] dark:text-[#F3F2EE] hover:border-[#CFE0D6] transition-colors cursor-pointer"
                    >
                      <FileText className="w-3 h-3 shrink-0 text-[#4A6B5D] dark:text-[#7C9A82]" />
                      <span className="truncate max-w-[160px]">
                        {linkedDoc.title}
                      </span>
                      <ArrowRight className="w-3 h-3 shrink-0 text-[#6B7280]" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Simple RSVP controls + member avatars */}
            {!past && (
              <div className="space-y-2 pt-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {RSVP_OPTIONS.map((opt) => {
                    const active = myRsvp === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={rsvpBusy}
                        onClick={() => void handleRsvp(opt.value)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs border transition-colors cursor-pointer disabled:opacity-60 ${
                          active
                            ? "bg-[#EBF1EE] border-[#CFE0D6] text-[#3D5A4E] font-medium"
                            : "bg-[#FAF9F6] border-[#E6E1D6] text-[#6B7280] hover:text-[#1F2937] hover:bg-[#F4F1EA]"
                        }`}
                      >
                        {active && <Check className="w-3 h-3" />}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>

                {(goingMembers.length > 0 || maybeMembers.length > 0) && (
                  <div className="flex items-center gap-2.5 pt-0.5">
                    {goingMembers.length > 0 && (
                      <div className="flex items-center gap-1.5">
                        <div className="flex -space-x-1.5">
                          {goingMembers.slice(0, 6).map((m) => (
                            <div
                              key={m.user_id}
                              title={`${m.display_name} — Going`}
                              className="w-6 h-6 rounded-full overflow-hidden bg-[#DDE6E1] text-[#4A6B5D] ring-2 ring-white dark:ring-[#1C1B19] flex items-center justify-center text-[10px] font-semibold"
                            >
                              {m.avatar_url ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={m.avatar_url}
                                  alt={m.display_name}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                getInitials(m.display_name)
                              )}
                            </div>
                          ))}
                        </div>
                        <span className="text-[11px] text-[#6B7280]">
                          {goingMembers.length} going
                        </span>
                      </div>
                    )}
                    {maybeMembers.length > 0 && (
                      <span className="text-[11px] text-[#6B7280]">
                        {goingMembers.length > 0 ? "· " : ""}
                        {maybeMembers.length} maybe
                      </span>
                    )}
                  </div>
                )}
                {rsvpError && (
                  <p className="text-[11px] text-[#9B3A3A]" role="alert">
                    {rsvpError}
                  </p>
                )}
              </div>
            )}

            {/* Gentle Post-Gathering Prompt */}
            {past && (
              <div className="rounded-xl bg-[#FAF9F6] dark:bg-[#141413] border border-[#E6E1D6] dark:border-[#2C2C28] p-3 space-y-2">
                <p className="text-xs text-[#6B7280] dark:text-[#A1A19A]">
                  How was your time together? Capture a takeaway while it&apos;s fresh:
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {onOpenPrayer && (
                    <button
                      type="button"
                      onClick={onOpenPrayer}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] text-[11px] font-medium text-[#1F2937] dark:text-[#F3F2EE] hover:border-[#CFE0D6] transition-colors cursor-pointer"
                    >
                      <Heart className="w-3 h-3 text-[#4A6B5D] dark:text-[#7C9A82]" />
                      <span>Add Prayer</span>
                    </button>
                  )}
                  {onOpenStones && (
                    <button
                      type="button"
                      onClick={onOpenStones}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] text-[11px] font-medium text-[#1F2937] dark:text-[#F3F2EE] hover:border-[#CFE0D6] transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3 text-[#C2964B] dark:text-[#E2B354]" />
                      <span>Add a Stone</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openScheduleNextModal(gathering)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#EBF1EE] dark:bg-[#1E2822] border border-[#CFE0D6] dark:border-[#2F4035] text-[11px] font-semibold text-[#3D5A4E] dark:text-[#7C9A82] hover:opacity-85 transition-opacity cursor-pointer"
                  >
                    <CalendarPlus className="w-3 h-3" />
                    <span>Schedule next</span>
                  </button>
                </div>
              </div>
            )}

            {/* Footer actions */}
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F0ECE3]">
              <button
                type="button"
                onClick={handleDownloadIcs}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4A6B5D] hover:opacity-80 transition-opacity cursor-pointer"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                <span>Add to Calendar (.ics)</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gathering-modal-title"
          onClick={() => !saving && !deleting && setModalOpen(false)}
        >
          <div
            className="w-full sm:max-w-md bg-[#FAF9F6] border border-[#E6E1D6] rounded-t-3xl sm:rounded-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2
                id="gathering-modal-title"
                className="font-editorial text-xl font-medium text-[#1F2937]"
              >
                {editingId ? "Edit Gathering" : "Schedule Gathering"}
              </h2>
              <button
                type="button"
                disabled={saving || deleting}
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#F4F1EA] hover:text-[#1F2937] disabled:opacity-50 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5">
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  Title
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Weekly Study"
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#E6E1D6] text-sm text-[#1F2937] focus:outline-none focus:border-[#4A6B5D]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                    Date &amp; Time
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={startsAtLocal}
                    onChange={(e) => setStartsAtLocal(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#E6E1D6] text-sm text-[#1F2937] focus:outline-none focus:border-[#4A6B5D]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                    Duration
                  </label>
                  <select
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#E6E1D6] text-sm text-[#1F2937] focus:outline-none focus:border-[#4A6B5D]"
                  >
                    {DURATION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  Location (optional)
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Living room, coffee shop, or room name"
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#E6E1D6] text-sm text-[#1F2937] focus:outline-none focus:border-[#4A6B5D]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  Video Link (optional)
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={meetingUrl}
                  onChange={(e) => setMeetingUrl(e.target.value)}
                  placeholder="https://meet.google.com/..."
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#E6E1D6] text-sm text-[#1F2937] focus:outline-none focus:border-[#4A6B5D]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  Repeats
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {RECURRENCE_OPTIONS.map((opt) => {
                    const active = recurrence === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setRecurrence(opt.value)}
                        className={`px-2.5 py-1.5 rounded-xl text-xs border transition-colors cursor-pointer ${
                          active
                            ? "bg-[#EBF1EE] border-[#CFE0D6] text-[#3D5A4E] font-medium"
                            : "bg-white border-[#E6E1D6] text-[#6B7280] hover:text-[#1F2937]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                    Scripture Passage (optional)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={passageBook}
                      onChange={(e) => {
                        const nextBook = e.target.value;
                        setPassageBook(nextBook);
                        const meta = BIBLE_BOOKS.find(
                          (b) => b.name === nextBook
                        );
                        if (meta && passageChapter > meta.chapters) {
                          setPassageChapter(1);
                        }
                      }}
                      className="flex-1 min-w-0 px-2.5 py-2 rounded-xl bg-white border border-[#E6E1D6] text-xs text-[#1F2937] focus:outline-none focus:border-[#4A6B5D]"
                    >
                      <option value="">None</option>
                      {BIBLE_BOOKS.map((b) => (
                        <option key={b.name} value={b.name}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                    {passageBook && (
                      <input
                        type="number"
                        min={1}
                        max={selectedBookMeta?.chapters ?? 150}
                        value={passageChapter}
                        onChange={(e) =>
                          setPassageChapter(
                            Math.max(1, Number(e.target.value) || 1)
                          )
                        }
                        aria-label="Chapter"
                        className="w-16 px-2 py-2 rounded-xl bg-white border border-[#E6E1D6] text-xs text-[#1F2937] focus:outline-none focus:border-[#4A6B5D]"
                      />
                    )}
                  </div>
                </div>

                {circleDocs.length > 0 && (
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                      Study Doc (optional)
                    </label>
                    <select
                      value={linkedDocId}
                      onChange={(e) => setLinkedDocId(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl bg-white border border-[#E6E1D6] text-xs text-[#1F2937] focus:outline-none focus:border-[#4A6B5D]"
                    >
                      <option value="">None</option>
                      {circleDocs.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.title}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  Notes (optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={600}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Passage to read ahead, snacks, or study notes"
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#E6E1D6] text-sm text-[#1F2937] focus:outline-none focus:border-[#4A6B5D] resize-none"
                />
              </div>

              {error && (
                <p className="text-xs text-[#9B3A3A] bg-[#FBF2F2] border border-[#EED3D3] rounded-xl px-3 py-2">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-between gap-2 pt-2">
                {editingId ? (
                  <button
                    type="button"
                    disabled={deleting || saving}
                    onClick={() => void handleDelete()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-[#9B3A3A] hover:bg-[#FBF2F2] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{deleting ? "Removing…" : "Remove"}</span>
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving || deleting}
                    onClick={() => setModalOpen(false)}
                    className="px-3.5 py-2 rounded-xl text-xs font-medium text-[#6B7280] hover:bg-[#F4F1EA] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving || deleting}
                    className="px-4 py-2 rounded-xl bg-[#4A6B5D] hover:bg-[#3D5A4E] text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {saving ? "Saving…" : editingId ? "Save changes" : "Schedule"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
