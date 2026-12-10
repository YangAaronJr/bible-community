"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Check,
  FileText,
  Heart,
  MessageSquare,
} from "lucide-react";
import { getInitials } from "@/components/ui/Navbar";
import { OliveBranchMark } from "@/components/ui/MinimalIllustrations";
import { isPrayerExpired } from "@/lib/circle/prayer-timeline";
import {
  chapterKey,
  getNextUnreadChapters,
  isRestDay,
  parseSharedPlan,
  resolveUnifiedPlanSequence,
} from "@/lib/plans/reading-plans";
import { createClient } from "@/lib/supabase/client";
import type { CircleInfo, CircleMemberProfile } from "@/lib/types/circle";
import { formatRelativeAgo } from "@/lib/ui/relative-time";

interface LatestPrayerPreview {
  id: string;
  userId: string;
  authorName: string;
  content: string;
  createdAt: string;
  praying: boolean;
}

interface LatestMessagePreview {
  senderName: string;
  snippet: string;
  createdAt: string;
}

interface ReadingSummary {
  planTitle: string;
  isSabbath: boolean;
  nextBook: string | null;
  nextChapter: number | null;
  nextLabel: string | null;
}

interface DocsSummary {
  count: number;
  latestTitle: string | null;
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
  onOpenSettings: () => void;
}

function formatMessageSnippet(content: string | null, hasImage: boolean): string {
  const trimmed = (content ?? "").trim();
  if (!trimmed) return hasImage ? "Shared a photo" : "New message";
  if (trimmed.startsWith("[Prayer]")) {
    return trimmed.replace(/^\[Prayer\]\s*/i, "Prayer: ");
  }
  return trimmed;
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
  onOpenSettings,
}: CircleHomeViewProps) {
  const [readingSummary, setReadingSummary] = useState<ReadingSummary | null>(
    null
  );
  const [activePrayerCount, setActivePrayerCount] = useState(0);
  const [latestPrayer, setLatestPrayer] = useState<LatestPrayerPreview | null>(
    null
  );
  const [togglingPrayer, setTogglingPrayer] = useState(false);
  const [latestMessage, setLatestMessage] =
    useState<LatestMessagePreview | null>(null);
  const [docsSummary, setDocsSummary] = useState<DocsSummary>({
    count: 0,
    latestTitle: null,
  });
  const [loading, setLoading] = useState(true);

  const loadHomeData = useCallback(async () => {
    const supabase = createClient();
    const memberMap = new Map(members.map((m) => [m.user_id, m.display_name]));

    const [
      { data: circlePlanRow },
      { data: progressRows },
      { data: prayerRows },
      { data: latestMsgRow },
      { data: docRows },
    ] = await Promise.all([
      supabase
        .from("reading_plans")
        .select("title, preset_id, books, chapters_per_day, rest_days")
        .eq("circle_id", circle.id)
        .eq("is_active", true)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("reading_progress")
        .select("book, chapter")
        .eq("user_id", currentUserId),
      supabase
        .from("prayer_requests")
        .select("id, user_id, content, is_answered, expires_at, created_at")
        .eq("circle_id", circle.id)
        .eq("is_answered", false)
        .order("created_at", { ascending: false })
        .limit(20),
      supabase
        .from("messages")
        .select("sender_id, content, image_url, created_at")
        .eq("circle_id", circle.id)
        .is("recipient_id", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("circle_docs")
        .select("id, title, updated_at")
        .eq("circle_id", circle.id)
        .order("updated_at", { ascending: false })
        .limit(10),
    ]);

    // 1. Resolve shared reading plan summary
    const completedKeys = new Set(
      (progressRows || []).map((r) => chapterKey(r.book, r.chapter))
    );

    if (circlePlanRow) {
      const presetId =
        circlePlanRow.preset_id === "nt-90" ||
        circlePlanRow.preset_id === "gospels-psalms"
          ? circlePlanRow.preset_id
          : null;
      const sequence = resolveUnifiedPlanSequence({
        presetId,
        books: circlePlanRow.books || [],
      });
      const rest = isRestDay(circlePlanRow.rest_days || []);
      const nextList = getNextUnreadChapters(
        sequence,
        completedKeys,
        circlePlanRow.chapters_per_day || 1
      );
      const first = nextList[0] ?? null;
      const last = nextList[nextList.length - 1] ?? null;
      const nextLabel =
        first && last && first.book === last.book && first.chapter !== last.chapter
          ? `${first.book} ${first.chapter}–${last.chapter}`
          : first
            ? `${first.book} ${first.chapter}`
            : null;
      setReadingSummary({
        planTitle: circlePlanRow.title,
        isSabbath: rest,
        nextBook: first?.book ?? null,
        nextChapter: first?.chapter ?? null,
        nextLabel,
      });
    } else if (circle.shared_plan_id) {
      const parsed = parseSharedPlan(circle.shared_plan_id);
      if (parsed) {
        const sequence =
          parsed.kind === "preset"
            ? parsed.preset.sequence
            : resolveUnifiedPlanSequence({
                presetId: null,
                books: parsed.custom.books,
              });
        const rest =
          parsed.kind === "custom" ? isRestDay(parsed.custom.restDays) : false;
        const perDay =
          parsed.kind === "preset"
            ? parsed.preset.dailyTargetCount
            : parsed.custom.chaptersPerDay;
        const nextList = getNextUnreadChapters(sequence, completedKeys, perDay);
        const first = nextList[0] ?? null;
        const last = nextList[nextList.length - 1] ?? null;
        const nextLabel =
          first &&
          last &&
          first.book === last.book &&
          first.chapter !== last.chapter
            ? `${first.book} ${first.chapter}–${last.chapter}`
            : first
              ? `${first.book} ${first.chapter}`
              : null;
        setReadingSummary({
          planTitle:
            parsed.kind === "preset" ? parsed.preset.title : parsed.custom.title,
          isSabbath: rest,
          nextBook: first?.book ?? null,
          nextChapter: first?.chapter ?? null,
          nextLabel,
        });
      } else {
        setReadingSummary(null);
      }
    } else {
      setReadingSummary(null);
    }

    // 2. Active prayer preview
    const activePrayers = (prayerRows || []).filter(
      (r) => !isPrayerExpired(r.expires_at, r.is_answered)
    );
    setActivePrayerCount(activePrayers.length);
    const newestPrayer = activePrayers[0] ?? null;
    if (newestPrayer) {
      const { data: myResp } = await supabase
        .from("prayer_responses")
        .select("prayer_id")
        .eq("prayer_id", newestPrayer.id)
        .eq("user_id", currentUserId)
        .maybeSingle();

      setLatestPrayer({
        id: newestPrayer.id,
        userId: newestPrayer.user_id,
        authorName: memberMap.get(newestPrayer.user_id) || "Circle Friend",
        content: newestPrayer.content,
        createdAt: newestPrayer.created_at,
        praying: Boolean(myResp),
      });
    } else {
      setLatestPrayer(null);
    }

    // 3. Latest group chat message
    if (latestMsgRow) {
      setLatestMessage({
        senderName:
          latestMsgRow.sender_id === currentUserId
            ? "You"
            : (memberMap.get(latestMsgRow.sender_id) || "Circle Friend").split(
                " "
              )[0],
        snippet: formatMessageSnippet(
          latestMsgRow.content,
          Boolean(latestMsgRow.image_url)
        ),
        createdAt: latestMsgRow.created_at,
      });
    } else {
      setLatestMessage(null);
    }

    // 4. Shared docs summary
    const docsList = docRows || [];
    setDocsSummary({
      count: docsList.length,
      latestTitle: docsList[0]?.title || null,
    });

    setLoading(false);
  }, [circle.id, circle.shared_plan_id, currentUserId, members]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadHomeData();
    });
    return () => {
      active = false;
    };
  }, [loadHomeData]);

  async function handleTogglePray() {
    if (!latestPrayer || togglingPrayer) return;
    setTogglingPrayer(true);
    const nextPraying = !latestPrayer.praying;
    setLatestPrayer((prev) => (prev ? { ...prev, praying: nextPraying } : prev));

    const supabase = createClient();
    const { error } = nextPraying
      ? await supabase.from("prayer_responses").insert({
          prayer_id: latestPrayer.id,
          user_id: currentUserId,
        })
      : await supabase
          .from("prayer_responses")
          .delete()
          .eq("prayer_id", latestPrayer.id)
          .eq("user_id", currentUserId);

    if (error) {
      setLatestPrayer((prev) =>
        prev ? { ...prev, praying: !nextPraying } : prev
      );
    }
    setTogglingPrayer(false);
  }

  const prayerAuthorFirst = latestPrayer
    ? latestPrayer.authorName.split(" ")[0]
    : "";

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
      <section className="bg-white border border-[#E6E1D6] rounded-2xl p-4 space-y-2.5">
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
          <div className="h-10 rounded-xl bg-[#F4F1EA] animate-pulse" />
        ) : readingSummary ? (
          <div className="flex items-center justify-between gap-3 pt-0.5">
            <div className="min-w-0">
              {readingSummary.isSabbath ? (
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
                    {readingSummary.nextLabel || readingSummary.planTitle}
                  </p>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    At your own pace with the circle
                  </p>
                </>
              )}
            </div>
            {readingSummary.nextBook && readingSummary.nextChapter && (
              <Link
                href={`/reader?book=${encodeURIComponent(readingSummary.nextBook)}&chapter=${readingSummary.nextChapter}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#4A6B5D] hover:bg-[#3D5A4E] text-white text-xs font-medium shrink-0 transition-colors"
              >
                <span>Read</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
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

      {/* Active Prayer Preview Card */}
      <section className="bg-white border border-[#E6E1D6] rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
            <Heart className="w-3.5 h-3.5 text-[#4A6B5D]" />
            <span>
              Prayer{activePrayerCount > 0 ? ` · ${activePrayerCount} active` : ""}
            </span>
          </span>
          <button
            type="button"
            onClick={onOpenPrayer}
            className="text-xs font-medium text-[#4A6B5D] hover:opacity-80 cursor-pointer"
          >
            {activePrayerCount > 0 ? "See all →" : "Add request →"}
          </button>
        </div>

        {loading ? (
          <div className="h-10 rounded-xl bg-[#F4F1EA] animate-pulse" />
        ) : latestPrayer ? (
          <div className="space-y-2.5">
            <p className="text-xs leading-relaxed text-[#1F2937] line-clamp-2">
              <span className="font-semibold">{prayerAuthorFirst}:</span>{" "}
              {latestPrayer.content}
            </p>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={togglingPrayer}
                onClick={handleTogglePray}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                  latestPrayer.praying
                    ? "bg-[#4A6B5D] border-[#4A6B5D] text-white"
                    : "bg-[#EBF1EE] border-[#CFE0D6] text-[#3D5A4E] hover:bg-[#DDE6E1]"
                }`}
              >
                {latestPrayer.praying ? (
                  <>
                    <Check className="w-3 h-3" />
                    <span>Praying for {prayerAuthorFirst}</span>
                  </>
                ) : (
                  <>
                    <Heart className="w-3 h-3" />
                    <span>Pray for {prayerAuthorFirst}</span>
                  </>
                )}
              </button>
              <span className="text-[11px] text-[#6B7280]">
                {formatRelativeAgo(latestPrayer.createdAt)}
              </span>
            </div>
          </div>
        ) : (
          <p className="text-xs text-[#6B7280]">
            No active prayer requests right now.
          </p>
        )}
      </section>

      {/* Group Chat Preview Card */}
      <button
        type="button"
        onClick={onOpenChat}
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
            {latestMessage && (
              <span className="text-[11px] text-[#6B7280]">
                · {formatRelativeAgo(latestMessage.createdAt)}
              </span>
            )}
          </div>
          {latestMessage ? (
            <p className="text-xs text-[#1F2937] truncate">
              <span className="font-semibold">{latestMessage.senderName}:</span>{" "}
              {latestMessage.snippet}
            </p>
          ) : (
            <p className="text-xs text-[#6B7280]">
              Start a conversation with your circle
            </p>
          )}
        </div>
        <ArrowRight className="w-4 h-4 text-[#6B7280] shrink-0" />
      </button>

      {/* Shared Docs Compact Card */}
      <button
        type="button"
        onClick={onOpenDocs}
        className="w-full text-left bg-white border border-[#E6E1D6] hover:border-[#CFE0D6] rounded-2xl p-4 flex items-center justify-between gap-3 transition-colors cursor-pointer"
      >
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-2">
            <FileText className="w-3.5 h-3.5 text-[#4A6B5D] shrink-0" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              Shared Docs{docsSummary.count > 0 ? ` · ${docsSummary.count}` : ""}
            </span>
          </div>
          <p className="text-xs text-[#6B7280] truncate">
            {docsSummary.latestTitle
              ? `Latest: ${docsSummary.latestTitle}`
              : "Collaborative study notes for your circle"}
          </p>
        </div>
        <ArrowRight className="w-4 h-4 text-[#6B7280] shrink-0" />
      </button>

      <OliveBranchMark className="w-5 h-5 text-[#4A6B5D]/50 mx-auto pt-1" />
    </div>
  );
}
