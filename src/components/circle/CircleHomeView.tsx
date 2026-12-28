"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  FileText,
  Heart,
  MessageSquare,
  Sparkles,
} from "lucide-react";
import { getInitials } from "@/components/ui/Navbar";
import { OliveBranchMark } from "@/components/ui/MinimalIllustrations";
import ConcludedPrayerPrompt, {
  type ConcludedPrayerCandidate,
} from "@/components/circle/ConcludedPrayerPrompt";
import NextGatheringCard from "@/components/circle/NextGatheringCard";
import PinnedVerseCard from "@/components/circle/PinnedVerseCard";
import {
  buildCircleUpdates,
  CIRCLE_UPDATES_WINDOW_MS,
  type CircleUpdateItem,
  type RawCirclePrayerUpdate,
} from "@/lib/circle/circle-updates";
import {
  chapterKey,
  formatShortCalendarDate,
  getScheduledCircleReading,
  groupChapterPassages,
  parseSharedPlan,
  resolveUnifiedPlanSequence,
  type ScheduledCircleReadingStatus,
} from "@/lib/plans/reading-plans";
import { makePlanKey } from "@/lib/plans/plan-lifecycle";
import { createClient } from "@/lib/supabase/client";
import type { CircleInfo, CircleMemberProfile } from "@/lib/types/circle";
import { formatRelativeAgo } from "@/lib/ui/relative-time";

interface ReadingPassageItem {
  label: string;
  book: string;
  chapter: number;
  isRead: boolean;
}

interface ReadingSummary {
  planTitle: string;
  status: ScheduledCircleReadingStatus;
  startDateLabel: string;
  dayNumber: number;
  totalReadingDays: number;
  todayAllRead: boolean;
  passages: ReadingPassageItem[];
}

interface CircleHomeViewProps {
  circle: CircleInfo;
  members: CircleMemberProfile[];
  currentUserId: string;
  sharedTodayIds: Set<string>;
  ringHaloMap: Map<string, number>;
  hasUnreadGroupChat: boolean;
  onOpenChat: () => void;
  onOpenPrayer: () => void;
  onOpenDocs: () => void;
  onOpenStones: () => void;
  onOpenSettings: () => void;
}

export default function CircleHomeView({
  circle,
  members,
  currentUserId,
  sharedTodayIds,
  ringHaloMap,
  hasUnreadGroupChat,
  onOpenChat,
  onOpenPrayer,
  onOpenDocs,
  onOpenStones,
  onOpenSettings,
}: CircleHomeViewProps) {
  const [readingSummary, setReadingSummary] = useState<ReadingSummary | null>(
    null
  );
  const [updates, setUpdates] = useState<CircleUpdateItem[]>([]);
  const [circlePrayers, setCirclePrayers] = useState<
    ConcludedPrayerCandidate[]
  >([]);
  const [togglingPrayerIds, setTogglingPrayerIds] = useState<Set<string>>(
    () => new Set()
  );
  const [loading, setLoading] = useState(true);

  const loadHomeData = useCallback(async () => {
    const supabase = createClient();
    const memberMap = new Map(members.map((m) => [m.user_id, m.display_name]));
    const sinceIso = new Date(Date.now() - CIRCLE_UPDATES_WINDOW_MS).toISOString();

    const [
      { data: progressRows },
      { data: prayerRows },
      { data: verseNoteRows },
      { data: chatMsgRows },
      { data: docRows },
    ] = await Promise.all([
      supabase
        .from("plan_chapter_progress")
        .select("book, chapter")
        .eq("user_id", currentUserId)
        .eq("plan_key", makePlanKey("circle", circle.id)),
      supabase
        .from("prayer_requests")
        .select("id, user_id, content, is_answered, expires_at, created_at")
        .eq("circle_id", circle.id)
        .order("created_at", { ascending: false })
        .limit(30),
      supabase
        .from("verse_notes")
        .select(
          "id, user_id, book, chapter, verse_start, verse_end, content, created_at"
        )
        .contains("target_circle_ids", [circle.id])
        .gte("created_at", sinceIso)
        .order("created_at", { ascending: false })
        .limit(15),
      supabase
        .from("messages")
        .select("id, sender_id, parent_id, content, image_url, created_at")
        .eq("circle_id", circle.id)
        .is("recipient_id", null)
        .is("parent_id", null)
        .gte("created_at", sinceIso)
        .order("created_at", { ascending: false })
        .limit(30),
      supabase
        .from("circle_docs")
        .select("id, title, updated_by, updated_at")
        .eq("circle_id", circle.id)
        .gte("updated_at", sinceIso)
        .order("updated_at", { ascending: false })
        .limit(10),
    ]);

    // 1. Resolve calendar-synced shared reading plan summary
    const completedKeys = new Set(
      (progressRows || []).map((r) => chapterKey(r.book, r.chapter))
    );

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
        const schedule = getScheduledCircleReading({
          sequence,
          chaptersPerDay: perDay,
          restDays,
          startDate: circle.shared_plan_start_date,
        });
        const passages: ReadingPassageItem[] = groupChapterPassages(
          schedule.chapters
        ).map((group) => ({
          label: group.label,
          book: group.book,
          chapter: group.startChapter,
          isRead: group.chapters.every((ch) =>
            completedKeys.has(chapterKey(ch.book, ch.chapter))
          ),
        }));
        const todayAllRead =
          passages.length > 0 && passages.every((p) => p.isRead);

        setReadingSummary({
          planTitle:
            parsed.kind === "preset" ? parsed.preset.title : parsed.custom.title,
          status: schedule.status,
          startDateLabel: formatShortCalendarDate(schedule.startDateKey),
          dayNumber: schedule.dayNumber,
          totalReadingDays: schedule.totalReadingDays,
          todayAllRead,
          passages,
        });
      } else {
        setReadingSummary(null);
      }
    } else {
      setReadingSummary(null);
    }

    // 2. Fetch prayer updates & user's own prayer responses for active prayers
    const prayersList = prayerRows || [];
    setCirclePrayers(prayersList);
    const prayerIds = prayersList.map((p) => p.id);
    let prayerUpdatesList: RawCirclePrayerUpdate[] = [];
    let prayedSet = new Set<string>();

    if (prayerIds.length > 0) {
      const [{ data: updRows }, { data: respRows }] = await Promise.all([
        supabase
          .from("prayer_updates")
          .select("prayer_id, user_id, kind, content, created_at")
          .in("prayer_id", prayerIds)
          .gte("created_at", sinceIso)
          .order("created_at", { ascending: false }),
        supabase
          .from("prayer_responses")
          .select("prayer_id")
          .in("prayer_id", prayerIds)
          .eq("user_id", currentUserId),
      ]);
      prayerUpdatesList = (updRows || []) as RawCirclePrayerUpdate[];
      prayedSet = new Set((respRows || []).map((r) => r.prayer_id));
    }

    // 3. Build calm, deduplicated Updates stream (7d, max 12; chat card only when unread)
    const built = buildCircleUpdates({
      currentUserId,
      memberNames: memberMap,
      prayers: prayersList,
      prayerUpdates: prayerUpdatesList,
      prayedIds: prayedSet,
      verseNotes: verseNoteRows || [],
      chatMessages: chatMsgRows || [],
      docs: docRows || [],
      includeChat: hasUnreadGroupChat,
    });

    setUpdates(built);
    setLoading(false);
  }, [
    circle.id,
    circle.shared_plan_id,
    circle.shared_plan_start_date,
    currentUserId,
    hasUnreadGroupChat,
    members,
  ]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadHomeData();
    });
    return () => {
      active = false;
    };
  }, [loadHomeData]);

  async function handleTogglePray(prayerId: string, currentlyPraying: boolean) {
    if (togglingPrayerIds.has(prayerId)) return;
    setTogglingPrayerIds((prev) => new Set(prev).add(prayerId));
    const nextPraying = !currentlyPraying;

    setUpdates((prev) =>
      prev.map((item) =>
        item.kind === "prayer" && item.prayerId === prayerId
          ? { ...item, praying: nextPraying }
          : item
      )
    );

    const supabase = createClient();
    const { error } = nextPraying
      ? await supabase.from("prayer_responses").insert({
          prayer_id: prayerId,
          user_id: currentUserId,
        })
      : await supabase
          .from("prayer_responses")
          .delete()
          .eq("prayer_id", prayerId)
          .eq("user_id", currentUserId);

    if (error) {
      setUpdates((prev) =>
        prev.map((item) =>
          item.kind === "prayer" && item.prayerId === prayerId
            ? { ...item, praying: currentlyPraying }
            : item
        )
      );
    }

    setTogglingPrayerIds((prev) => {
      const next = new Set(prev);
      next.delete(prayerId);
      return next;
    });
  }

  return (
    <div className="space-y-4">
      {/* Single-Row Horizontally Scrollable Member PFP Strip */}
      <section aria-label="Circle members" className="-mx-1 px-1">
        <div className="flex items-center gap-3 overflow-x-auto pb-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {members.map((member) => {
            const sharedToday = sharedTodayIds.has(member.user_id);
            const hasRingHalo = ringHaloMap.has(member.user_id);
            const firstName = member.display_name.split(" ")[0];

            return (
              <Link
                key={member.user_id}
                href={`/members/${member.user_id}`}
                className="flex flex-col items-center gap-1.5 shrink-0 w-14 group"
              >
                <div className="relative">
                  {hasRingHalo && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-1 rounded-full bg-[#7C9A82]/20 ring-2 ring-[#7C9A82]/55"
                    />
                  )}
                  <div
                    className={`relative w-12 h-12 rounded-full p-0.5 transition-transform group-hover:scale-105 ${
                      sharedToday
                        ? "ring-2 ring-[#4A6B5D]"
                        : "ring-1 ring-[#E6E1D6]"
                    }`}
                  >
                    <div className="w-full h-full rounded-full overflow-hidden bg-[#DDE6E1] text-[#4A6B5D] flex items-center justify-center font-semibold text-xs select-none">
                      {member.avatar_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={member.avatar_url}
                          alt={member.display_name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        getInitials(member.display_name)
                      )}
                    </div>
                  </div>
                  {sharedToday && (
                    <span
                      className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-[#4A6B5D] border-2 border-[#FAF9F6] dark:border-[#141413]"
                      title="Shared reflection today"
                    />
                  )}
                </div>
                <span className="text-[11px] text-[#6B7280] group-hover:text-[#1F2937] truncate w-full text-center transition-colors">
                  {firstName}
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Shared Reading Card */}
      <section className="bg-white border border-[#E6E1D6] rounded-2xl p-4 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#4A6B5D]">
            <BookOpen className="w-3.5 h-3.5" />
            <span>Reading Together</span>
          </span>
          {readingSummary && (
            <span className="text-[11px] text-[#6B7280] truncate max-w-[170px]">
              {readingSummary.planTitle}
            </span>
          )}
        </div>

        {loading ? (
          <div className="h-9 rounded-xl bg-[#F4F1EA] animate-pulse" />
        ) : readingSummary ? (
          readingSummary.status === "reading" &&
          readingSummary.passages.length > 1 ? (
            <div className="space-y-2.5 pt-0.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-[#6B7280] flex items-center gap-1.5">
                  <span>
                    Day {readingSummary.dayNumber} of{" "}
                    {readingSummary.totalReadingDays}
                  </span>
                  {readingSummary.todayAllRead && (
                    <span className="inline-flex items-center gap-0.5 text-[#4A6B5D] font-medium">
                      · <Check className="w-3 h-3" /> Read today
                    </span>
                  )}
                </p>
              </div>
              <div className="space-y-2">
                {readingSummary.passages.map((passage) => (
                  <Link
                    key={`${passage.book}-${passage.chapter}`}
                    href={`/reader?book=${encodeURIComponent(passage.book)}&chapter=${passage.chapter}`}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#FAF9F6] dark:bg-[#141413] border border-[#E6E1D6] dark:border-[#2C2C28] hover:border-[#CFE0D6] dark:hover:border-[#36493C] transition-colors group"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                          passage.isRead
                            ? "bg-[#4A6B5D] text-white"
                            : "border border-[#CFE0D6] dark:border-[#36493C] bg-white dark:bg-[#1C1C1A]"
                        }`}
                      >
                        {passage.isRead && <Check className="w-3 h-3" />}
                      </span>
                      <span className="font-editorial text-lg font-medium text-[#1F2937] dark:text-[#F3F2EE] leading-snug truncate">
                        {passage.label}
                      </span>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-medium shrink-0 ${
                        passage.isRead
                          ? "text-[#4A6B5D] dark:text-[#7C9A82]"
                          : "text-[#4A6B5D] dark:text-[#7C9A82] group-hover:translate-x-0.5 transition-transform"
                      }`}
                    >
                      <span>{passage.isRead ? "Re-read" : "Read"}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3 pt-0.5">
              <div className="min-w-0">
                {readingSummary.status === "completed" ? (
                  <>
                    <p className="font-editorial text-xl font-medium text-[#1F2937] leading-snug">
                      Plan Finished
                    </p>
                    <p className="text-xs text-[#6B7280] mt-0.5">
                      Your circle has finished this reading plan
                    </p>
                  </>
                ) : readingSummary.status === "upcoming" ? (
                  <>
                    <p className="font-editorial text-xl font-medium text-[#1F2937] leading-snug">
                      Starts {readingSummary.startDateLabel}
                    </p>
                    <p className="text-xs text-[#6B7280] mt-0.5">
                      Your circle&apos;s shared reading begins soon
                    </p>
                  </>
                ) : readingSummary.status === "rest" ? (
                  <>
                    <p className="font-editorial text-xl font-medium text-[#1F2937] leading-snug">
                      Sabbath Rest Day
                    </p>
                    <p className="text-xs text-[#6B7280] mt-0.5">
                      Rest and linger in what you&apos;ve read
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-editorial text-xl font-medium text-[#1F2937] leading-snug truncate">
                      {readingSummary.passages[0]?.label ||
                        readingSummary.planTitle}
                    </p>
                    <p className="text-xs text-[#6B7280] mt-0.5 flex items-center gap-1.5">
                      <span>
                        Day {readingSummary.dayNumber} of{" "}
                        {readingSummary.totalReadingDays}
                      </span>
                      {readingSummary.todayAllRead && (
                        <span className="inline-flex items-center gap-0.5 text-[#4A6B5D] font-medium">
                          · <Check className="w-3 h-3" /> Read today
                        </span>
                      )}
                    </p>
                  </>
                )}
              </div>
              {readingSummary.status === "completed" ? (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="text-xs font-semibold text-[#4A6B5D] hover:opacity-80 shrink-0 cursor-pointer"
                >
                  Choose next plan →
                </button>
              ) : readingSummary.status === "upcoming" ? (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="text-xs font-semibold text-[#4A6B5D] hover:opacity-80 shrink-0 cursor-pointer"
                >
                  Settings →
                </button>
              ) : readingSummary.passages[0] ? (
                <Link
                  href={`/reader?book=${encodeURIComponent(readingSummary.passages[0].book)}&chapter=${readingSummary.passages[0].chapter}`}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium shrink-0 transition-colors ${
                    readingSummary.todayAllRead
                      ? "bg-[#EBF1EE] border border-[#CFE0D6] text-[#3D5A4E] hover:bg-[#DDE6E1]"
                      : "bg-[#4A6B5D] hover:bg-[#3D5A4E] text-white"
                  }`}
                >
                  <span>
                    {readingSummary.todayAllRead ? "Re-read" : "Read"}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              ) : null}
            </div>
          )
        ) : (
          <div className="flex items-center justify-between gap-3 pt-0.5">
            <p className="text-xs text-[#6B7280]">
              No shared reading plan selected yet.
            </p>
            <button
              type="button"
              onClick={onOpenSettings}
              className="text-xs font-semibold text-[#4A6B5D] hover:opacity-80 shrink-0 cursor-pointer"
            >
              Choose plan →
            </button>
          </div>
        )}
      </section>

      {/* Pinned Verse of the Week (#212) */}
      <PinnedVerseCard
        circleId={circle.id}
        members={members}
        currentUserId={currentUserId}
      />

      {/* Next Gathering Card (#215) */}
      <NextGatheringCard
        circleId={circle.id}
        circleName={circle.name}
        members={members}
        currentUserId={currentUserId}
        onOpenDocs={onOpenDocs}
        onOpenPrayer={onOpenPrayer}
        onOpenStones={onOpenStones}
      />

      {/* Gentle Prayer Check-In for user's own concluded timed prayers */}
      <ConcludedPrayerPrompt
        prayers={circlePrayers}
        currentUserId={currentUserId}
        onUpdated={() => void loadHomeData()}
      />

      {/* Scrollable Circle Updates Stream */}
      <section aria-label="Circle updates" className="space-y-3 pt-1">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
            Updates
          </h2>
          <span className="text-[11px] text-[#6B7280]">Past 7 days</span>
        </div>

        {loading ? (
          <div className="space-y-3">
            <div className="h-20 rounded-2xl bg-white border border-[#E6E1D6] animate-pulse" />
            <div className="h-16 rounded-2xl bg-white border border-[#E6E1D6] animate-pulse" />
          </div>
        ) : updates.length === 0 ? (
          <div className="bg-white border border-[#E6E1D6] rounded-2xl p-5 text-center space-y-3">
            <p className="text-xs text-[#6B7280]">
              All quiet this week. Check in with your circle when you&apos;re ready.
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={onOpenChat}
                className="px-3.5 py-1.5 rounded-xl bg-[#EBF1EE] border border-[#CFE0D6] text-xs font-medium text-[#3D5A4E] hover:bg-[#DDE6E1] transition-colors cursor-pointer"
              >
                Open Chat
              </button>
              <button
                type="button"
                onClick={onOpenPrayer}
                className="px-3.5 py-1.5 rounded-xl bg-[#F4F1EA] border border-[#E6E1D6] text-xs font-medium text-[#1F2937] hover:bg-[#EAE5DA] transition-colors cursor-pointer"
              >
                Share Prayer
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {updates.map((item) => {
              if (item.kind === "prayer") {
                const busy = togglingPrayerIds.has(item.prayerId);
                return (
                  <article
                    key={item.id}
                    className="bg-white border border-[#E6E1D6] rounded-2xl p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                        {item.isAnswered ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#4A6B5D]" />
                        ) : (
                          <Heart className="w-3.5 h-3.5 text-[#4A6B5D]" />
                        )}
                        <span className={item.isAnswered ? "text-[#4A6B5D]" : undefined}>
                          {item.isAnswered
                            ? "Answered Prayer"
                            : item.isUpdate
                              ? "Prayer Update"
                              : "Prayer Request"}
                        </span>
                      </span>
                      <span className="text-[11px] text-[#6B7280]">
                        {formatRelativeAgo(item.timestamp)}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-[#1F2937] line-clamp-3">
                      <span className="font-semibold">{item.authorName}:</span>{" "}
                      {item.content}
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      {item.isAnswered ? (
                        <span className="text-[11px] text-[#4A6B5D] font-medium">
                          Give thanks together
                        </span>
                      ) : item.authorId === currentUserId ? (
                        <span className="text-[11px] text-[#6B7280]">
                          Your prayer request
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            handleTogglePray(item.prayerId, item.praying)
                          }
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                            item.praying
                              ? "bg-[#4A6B5D] border-[#4A6B5D] text-white"
                              : "bg-[#EBF1EE] border-[#CFE0D6] text-[#3D5A4E] hover:bg-[#DDE6E1]"
                          }`}
                        >
                          {item.praying ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>Praying for {item.authorName}</span>
                            </>
                          ) : (
                            <>
                              <Heart className="w-3 h-3" />
                              <span>Pray for {item.authorName}</span>
                            </>
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={onOpenPrayer}
                        className="text-xs font-medium text-[#4A6B5D] hover:opacity-80 cursor-pointer"
                      >
                        Open Prayer →
                      </button>
                    </div>
                  </article>
                );
              }

              if (item.kind === "reflection") {
                const verseLabel =
                  item.verseStart === item.verseEnd
                    ? `${item.book} ${item.chapter}:${item.verseStart}`
                    : `${item.book} ${item.chapter}:${item.verseStart}–${item.verseEnd}`;
                return (
                  <article
                    key={item.id}
                    className="bg-white border border-[#E6E1D6] rounded-2xl p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                        <Sparkles className="w-3.5 h-3.5 text-[#4A6B5D]" />
                        <span>{item.authorName} reflected</span>
                      </span>
                      <span className="text-[11px] text-[#6B7280]">
                        {formatRelativeAgo(item.timestamp)}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-[#1F2937] line-clamp-3">
                      {item.content}
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="font-editorial text-xs text-[#4A6B5D] font-medium">
                        {verseLabel}
                      </span>
                      <Link
                        href={`/reader?book=${encodeURIComponent(item.book)}&chapter=${item.chapter}&verse=${item.verseStart}`}
                        className="text-xs font-medium text-[#4A6B5D] hover:opacity-80"
                      >
                        Read verse →
                      </Link>
                    </div>
                  </article>
                );
              }

              if (item.kind === "chat") {
                const peopleLabel =
                  item.otherParticipantCount > 0
                    ? `${item.latestSenderName} & ${item.otherParticipantCount} ${item.otherParticipantCount === 1 ? "other" : "others"}`
                    : item.latestSenderName;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setUpdates((prev) =>
                        prev.filter((u) => u.kind !== "chat")
                      );
                      onOpenChat();
                    }}
                    className="w-full text-left bg-white border border-[#E6E1D6] hover:border-[#CFE0D6] rounded-2xl p-4 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <MessageSquare className="w-3.5 h-3.5 text-[#4A6B5D] shrink-0" />
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                          Group Chat
                        </span>
                        {hasUnreadGroupChat && (
                          <span
                            aria-label="Unread messages"
                            className="w-2 h-2 rounded-full bg-[#4A6B5D]"
                          />
                        )}
                        <span className="text-[11px] text-[#6B7280]">
                          · {formatRelativeAgo(item.timestamp)}
                        </span>
                      </div>
                      <p className="text-xs text-[#1F2937] truncate">
                        <span className="font-semibold">{peopleLabel}:</span>{" "}
                        {item.snippet}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#6B7280] shrink-0" />
                  </button>
                );
              }

              // doc update
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={onOpenDocs}
                  className="w-full text-left bg-white border border-[#E6E1D6] hover:border-[#CFE0D6] rounded-2xl p-4 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <FileText className="w-3.5 h-3.5 text-[#4A6B5D] shrink-0" />
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                        Shared Doc
                      </span>
                      <span className="text-[11px] text-[#6B7280]">
                        · {formatRelativeAgo(item.timestamp)}
                      </span>
                    </div>
                    <p className="text-xs text-[#1F2937] truncate">
                      <span className="font-semibold">{item.authorName}</span>{" "}
                      updated <span className="font-medium">{item.title}</span>
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#6B7280] shrink-0" />
                </button>
              );
            })}
          </div>
        )}
      </section>

      <OliveBranchMark className="w-5 h-5 text-[#4A6B5D]/50 mx-auto pt-1" />
    </div>
  );
}
