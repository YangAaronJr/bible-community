"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookMarked,
  BookOpen,
  Check,
  Heart,
  Loader2,
  MessageSquare,
  PauseCircle,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import Navbar, { getInitials } from "@/components/ui/Navbar";
import { OliveBranchMark } from "@/components/ui/MinimalIllustrations";
import type { InitialSessionProfile } from "@/lib/auth/server-auth";
import { fetchLatestIncomingDms, isDmUnread } from "@/lib/chat/unread-dms";
import { createClient } from "@/lib/supabase/client";
import {
  canRestorePreviousPlan,
  formatPlanUpdateSummary,
} from "@/lib/plans/circle-plan-updates";
import {
  computePlanProgress,
  groupPlanProgressByKey,
  makePlanKey,
  shouldRecordPlanCompletion,
} from "@/lib/plans/plan-lifecycle";
import {
  READING_PLAN_PRESETS,
  chapterKey,
  combineDailyReadings,
  formatLocalDateKey,
  formatShortCalendarDate,
  getNextUnreadChapters,
  getScheduledCircleReading,
  getScheduleSequence,
  isPresetPlanId,
  isRestDay,
  parseSharedPlan,
  resolveTrackSequence,
  resolveUnifiedPlanSequence,
  type ChapterRef,
  type CustomScheduleSlot,
  type DailyReadingSource,
  type ReadingPlanPreset,
  type UnifiedPlan,
} from "@/lib/plans/reading-plans";

interface ProgressEntry {
  book: string;
  chapter: number;
  read_in_physical_bible: boolean;
}

interface FriendDmUpdate {
  kind: "friend-dm";
  id: string;
  friendshipId: string;
  actorName: string;
  avatarUrl: string | null;
  unread: boolean;
  createdAt: string;
}

interface FriendRequestUpdate {
  kind: "friend-request";
  id: string;
  friendshipId: string;
  requesterId: string;
  actorName: string;
  avatarUrl: string | null;
  createdAt: string;
}

interface CircleActivityUpdate {
  kind: "circle-activity";
  id: string;
  circleId: string;
  circleName: string;
  avatarUrl: string | null;
  createdAt: string;
}

interface CirclePlanUpdate {
  kind: "circle-plan-update";
  id: string;
  circleId: string;
  circleName: string;
  avatarUrl: string | null;
  actorName: string | null;
  planId: string | null;
  planTitle: string | null;
  previousPlanId: string | null;
  previousPlanTitle: string | null;
  createdAt: string;
}

interface GranularNotificationUpdate {
  kind: "notification";
  id: string;
  notificationId: string;
  notificationKind:
    | "prayer_tap"
    | "thread_reply"
    | "mention"
    | "verse_note"
    | "prayer_update";
  actorName: string;
  avatarUrl: string | null;
  title: string;
  body: string | null;
  href: string;
  createdAt: string;
}

type UpdateItem =
  | FriendDmUpdate
  | FriendRequestUpdate
  | CircleActivityUpdate
  | CirclePlanUpdate
  | GranularNotificationUpdate;

interface CustomScheduleState {
  id: string;
  title: string;
  rest_days: number[];
  schedule_items: CustomScheduleSlot[];
}

interface HomeSnapshot {
  userId: string | null;
  planId: "nt-90" | "gospels-psalms" | null;
  planResting: boolean;
  progressMap: Map<string, ProgressEntry>;
  planProgressByKey: Map<string, Set<string>>;
  activeCustomSchedule: CustomScheduleState | null;
  activeCirclePlan: UnifiedPlan | null;
  updates: UpdateItem[];
}

function getLatestTimestampMs(...isos: Array<string | null | undefined>): number {
  let max = 0;
  for (const iso of isos) {
    if (!iso) continue;
    const ms = new Date(iso).getTime();
    if (Number.isFinite(ms) && ms > max) {
      max = ms;
    }
  }
  return max;
}

async function fetchHomeSnapshot(): Promise<HomeSnapshot> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let planId: "nt-90" | "gospels-psalms" | null = null;
  if (typeof window !== "undefined") {
    try {
      const savedPlan = localStorage.getItem("selected_reading_plan");
      if (savedPlan === "nt-90" || savedPlan === "gospels-psalms") {
        planId = savedPlan;
      }
    } catch {
      // Ignore storage read errors
    }
  }

  if (!user) {
    return {
      userId: null,
      planId,
      planResting: false,
      progressMap: new Map(),
      planProgressByKey: new Map(),
      activeCustomSchedule: null,
      activeCirclePlan: null,
      updates: [],
    };
  }

  const [
    { data: progressRows },
    { data: planProgRows },
    { data: activeSched },
    { data: profileRow },
  ] = await Promise.all([
    supabase
      .from("reading_progress")
      .select("book, chapter, read_in_physical_bible")
      .eq("user_id", user.id),
    supabase
      .from("plan_chapter_progress")
      .select("plan_key, book, chapter")
      .eq("user_id", user.id),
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
  ]);

  if (isPresetPlanId(profileRow?.active_plan_id)) {
    planId = profileRow.active_plan_id;
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("selected_reading_plan", planId);
      } catch {
        // Ignore storage write errors
      }
    }
  }
  const planResting = Boolean(profileRow?.plan_resting);
  const planProgressByKey = groupPlanProgressByKey(planProgRows || []);

  const map = new Map<string, ProgressEntry>();
  for (const row of progressRows || []) {
    map.set(chapterKey(row.book, row.chapter), row);
  }

  const activeCustomSchedule: CustomScheduleState | null = activeSched
    ? {
        id: activeSched.id,
        title: activeSched.title,
        rest_days: activeSched.rest_days ?? [],
        schedule_items: Array.isArray(activeSched.schedule_items)
          ? (activeSched.schedule_items as unknown as CustomScheduleSlot[])
          : [],
      }
    : null;

  // Fetch minimalist Updates: pending incoming requests, unread 1-on-1 DMs, granular notifications & Circle activity
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const [
    { data: friendships },
    { data: memberships },
    { data: readStates },
    { data: rawNotifications },
  ] = await Promise.all([
    supabase
      .from("friendships")
      .select("id, requester_id, addressee_id, status, created_at")
      .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`),
    supabase
      .from("circle_members")
      .select("circle_id")
      .eq("user_id", user.id),
    supabase
      .from("user_read_states")
      .select("scope_type, scope_id, last_read_at")
      .eq("user_id", user.id),
    supabase
      .from("notifications")
      .select("id, actor_id, kind, title, body, href, created_at")
      .eq("user_id", user.id)
      .is("read_at", null)
      .is("dismissed_at", null)
      .order("created_at", { ascending: false })
      .limit(12),
  ]);

  const dmReadMap = new Map<string, string>();
  const circleReadMap = new Map<string, string>();
  const circleActivityReadMap = new Map<string, string>();
  const planUpdateDismissMap = new Map<string, string>();
  for (const rs of readStates || []) {
    if (rs.scope_type === "dm") {
      dmReadMap.set(rs.scope_id, rs.last_read_at);
    } else if (rs.scope_type === "circle") {
      circleReadMap.set(rs.scope_id, rs.last_read_at);
    } else if (rs.scope_type === "circle_activity") {
      circleActivityReadMap.set(rs.scope_id, rs.last_read_at);
    } else if (rs.scope_type === "circle_plan_update") {
      planUpdateDismissMap.set(rs.scope_id, rs.last_read_at);
    }
  }

  const items: UpdateItem[] = [];
  const allFriendships = friendships || [];
  const acceptedFriendships = allFriendships.filter(
    (f) => f.status === "accepted"
  );
  const incomingRequests = allFriendships.filter(
    (f) => f.status === "pending" && f.addressee_id === user.id
  );

  // 1. Incoming 1-on-1 Friend DMs (batched query across accepted friendships)
  const unreadDms: Array<{
    friendshipId: string;
    senderId: string;
    createdAt: string;
  }> = [];

  if (acceptedFriendships.length > 0) {
    const latestByFriendship = await fetchLatestIncomingDms(
      supabase,
      user.id,
      acceptedFriendships.map((f) => f.id)
    );

    for (const dm of latestByFriendship.values()) {
      if (isDmUnread(dm.friendshipId, dm.createdAt, dmReadMap.get(dm.friendshipId))) {
        unreadDms.push({
          friendshipId: dm.friendshipId,
          senderId: dm.senderId,
          createdAt: dm.createdAt,
        });
      }
    }
  }

  // Hydrate profiles for unread DM senders, incoming friend requests & granular notifications
  const actorIdsToHydrate = Array.from(
    new Set([
      ...unreadDms.map((d) => d.senderId),
      ...incomingRequests.map((r) => r.requester_id),
      ...(rawNotifications || [])
        .map((n) => n.actor_id)
        .filter((id): id is string => Boolean(id)),
    ])
  );

  if (actorIdsToHydrate.length > 0 || (rawNotifications || []).length > 0) {
    const { data: profs } =
      actorIdsToHydrate.length > 0
        ? await supabase
            .from("profiles")
            .select("id, display_name, avatar_url")
            .in("id", actorIdsToHydrate)
        : { data: [] };
    const profMap = new Map((profs || []).map((p) => [p.id, p]));

    for (const dm of unreadDms) {
      const prof = profMap.get(dm.senderId);
      items.push({
        kind: "friend-dm",
        id: `dm-${dm.friendshipId}`,
        friendshipId: dm.friendshipId,
        actorName: prof?.display_name || "Friend",
        avatarUrl: prof?.avatar_url || null,
        unread: true,
        createdAt: dm.createdAt,
      });
    }

    for (const req of incomingRequests) {
      const prof = profMap.get(req.requester_id);
      items.push({
        kind: "friend-request",
        id: `req-${req.id}`,
        friendshipId: req.id,
        requesterId: req.requester_id,
        actorName: prof?.display_name || "Fellow Reader",
        avatarUrl: prof?.avatar_url || null,
        createdAt: req.created_at,
      });
    }

    for (const n of rawNotifications || []) {
      const prof = n.actor_id ? profMap.get(n.actor_id) : undefined;
      items.push({
        kind: "notification",
        id: `notif-${n.id}`,
        notificationId: n.id,
        notificationKind: n.kind,
        actorName: prof?.display_name || "Fellow Reader",
        avatarUrl: prof?.avatar_url || null,
        title: n.title,
        body: n.body,
        href: n.href,
        createdAt: n.created_at,
      });
    }
  }

  // 2. Non-granular Circle activity indicators
  const circleIds = (memberships || []).map((m) => m.circle_id);
  let activeCirclePlan: UnifiedPlan | null = null;
  const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  if (circleIds.length > 0) {
    const [
      { data: circleRows },
      { data: recentCircleMsgs },
      { data: recentPrayers },
      { data: recentDocs },
      { data: recentPlanUpdates },
    ] = await Promise.all([
      supabase
        .from("circles")
        .select("id, name, avatar_url, shared_plan_id, shared_plan_start_date")
        .in("id", circleIds),
      supabase
        .from("messages")
        .select("circle_id, created_at")
        .in("circle_id", circleIds)
        .is("recipient_id", null)
        .neq("sender_id", user.id)
        .gte("created_at", since24h)
        .order("created_at", { ascending: false })
        .limit(30),
      supabase
        .from("prayer_requests")
        .select("circle_id, created_at")
        .in("circle_id", circleIds)
        .neq("user_id", user.id)
        .gte("created_at", since24h)
        .order("created_at", { ascending: false })
        .limit(20),
      supabase
        .from("circle_docs")
        .select("circle_id, updated_at")
        .in("circle_id", circleIds)
        .neq("updated_by", user.id)
        .gte("updated_at", since24h)
        .order("updated_at", { ascending: false })
        .limit(20),
      supabase
        .from("circle_plan_updates")
        .select(
          "id, circle_id, actor_id, plan_id, plan_title, previous_plan_id, previous_plan_title, created_at"
        )
        .in("circle_id", circleIds)
        .neq("actor_id", user.id)
        .gte("created_at", since7d)
        .order("created_at", { ascending: false })
        .limit(10),
    ]);

    const preferredCircleId =
      typeof window !== "undefined"
        ? localStorage.getItem("active_circle_id")
        : null;
    const sortedCircles = [...(circleRows || [])].sort((a, b) =>
      a.id === preferredCircleId ? -1 : b.id === preferredCircleId ? 1 : 0
    );
    for (const c of sortedCircles) {
      const parsed = parseSharedPlan(c.shared_plan_id);
      if (parsed) {
        activeCirclePlan =
          parsed.kind === "preset"
            ? {
                id: `circle-${c.id}`,
                title: parsed.preset.title,
                presetId: parsed.preset.id,
                books: [],
                chaptersPerDay: parsed.preset.dailyTargetCount,
                restDays: [],
                source: "circle",
                circleId: c.id,
                circleName: c.name,
                startDate: c.shared_plan_start_date ?? null,
              }
            : {
                id: `circle-${c.id}`,
                title: parsed.custom.title,
                presetId: null,
                books: parsed.custom.books,
                chaptersPerDay: parsed.custom.chaptersPerDay,
                restDays: parsed.custom.restDays,
                source: "circle",
                circleId: c.id,
                circleName: c.name,
                startDate: c.shared_plan_start_date ?? null,
              };
        break;
      }
    }

    const planActorIds = Array.from(
      new Set((recentPlanUpdates || []).map((pu) => pu.actor_id).filter(Boolean))
    );
    const { data: planActorProfs } =
      planActorIds.length > 0
        ? await supabase
            .from("profiles")
            .select("id, display_name")
            .in("id", planActorIds)
        : { data: [] };
    const planActorMap = new Map(
      (planActorProfs || []).map((p) => [p.id, p.display_name])
    );

    const circleById = new Map((circleRows || []).map((c) => [c.id, c]));
    const seenPlanUpdateCircle = new Set<string>();
    for (const pu of recentPlanUpdates || []) {
      if (seenPlanUpdateCircle.has(pu.circle_id)) continue;
      seenPlanUpdateCircle.add(pu.circle_id);
      const dismissedLocal =
        typeof window !== "undefined" &&
        localStorage.getItem(`dismissed_plan_update_${pu.id}`) === "1";
      const dismissedRemote = planUpdateDismissMap.has(pu.id);
      if (dismissedLocal || dismissedRemote) continue;
      const c = circleById.get(pu.circle_id);
      if (!c) continue;
      items.push({
        kind: "circle-plan-update",
        id: pu.id,
        circleId: pu.circle_id,
        circleName: c.name,
        avatarUrl: c.avatar_url,
        actorName: planActorMap.get(pu.actor_id) ?? null,
        planId: pu.plan_id,
        planTitle: pu.plan_title,
        previousPlanId: pu.previous_plan_id ?? null,
        previousPlanTitle: pu.previous_plan_title ?? null,
        createdAt: pu.created_at,
      });
    }

    const latestActivityByCircle = new Map<string, string>();
    const recordCircleActivity = (cid: string | null, iso: string) => {
      if (!cid) return;
      const prev = latestActivityByCircle.get(cid);
      if (!prev || iso > prev) latestActivityByCircle.set(cid, iso);
    };

    for (const m of recentCircleMsgs || []) {
      recordCircleActivity(m.circle_id, m.created_at);
    }
    for (const p of recentPrayers || []) {
      recordCircleActivity(p.circle_id, p.created_at);
    }
    for (const d of recentDocs || []) {
      recordCircleActivity(d.circle_id, d.updated_at);
    }

    for (const c of circleRows || []) {
      const latestAt = latestActivityByCircle.get(c.id);
      if (!latestAt) continue;
      const localRoomRead =
        typeof window !== "undefined"
          ? localStorage.getItem(`circle_room_last_read_${c.id}`)
          : null;
      const localChatRead =
        typeof window !== "undefined"
          ? localStorage.getItem(`circle_chat_last_read_${c.id}`)
          : null;
      const lastReadMs = getLatestTimestampMs(
        circleReadMap.get(c.id),
        circleActivityReadMap.get(c.id),
        localRoomRead,
        localChatRead
      );
      if (lastReadMs === 0 || new Date(latestAt).getTime() > lastReadMs) {
        items.push({
          kind: "circle-activity",
          id: `circle-${c.id}`,
          circleId: c.id,
          circleName: c.name,
          avatarUrl: c.avatar_url,
          createdAt: latestAt,
        });
      }
    }
  }

  items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    userId: user.id,
    planId,
    planResting,
    progressMap: map,
    planProgressByKey,
    activeCustomSchedule,
    activeCirclePlan,
    updates: items.slice(0, 10),
  };
}

export default function HomeClient({
  userId: initialUserId,
  displayName: initialDisplayName,
  avatarUrl: initialAvatarUrl,
}: InitialSessionProfile) {
  const [userId, setUserId] = useState<string | null>(initialUserId ?? null);
  const [clientAuthResolved, setClientAuthResolved] = useState(false);
  const [loading, setLoading] = useState(initialUserId !== null);
  const [planId, setPlanId] = useState<"nt-90" | "gospels-psalms">("nt-90");
  const [planResting, setPlanResting] = useState(false);
  const [, setProgressMap] = useState<Map<string, ProgressEntry>>(
    new Map()
  );
  const [planProgressByKey, setPlanProgressByKey] = useState<
    Map<string, Set<string>>
  >(() => new Map());
  const [planActionBusy, setPlanActionBusy] = useState(false);
  const [recentlyCompletedKeys, setRecentlyCompletedKeys] = useState<
    Set<string>
  >(new Set());
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [updates, setUpdates] = useState<UpdateItem[]>([]);
  const [activeCustomSchedule, setActiveCustomSchedule] =
    useState<CustomScheduleState | null>(null);
  const [activeCirclePlan, setActiveCirclePlan] = useState<UnifiedPlan | null>(
    null
  );
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const [activeReadingIdx, setActiveReadingIdx] = useState(0);

  const authResolved = initialUserId !== undefined || clientAuthResolved;

  const applySnapshot = useCallback((snap: HomeSnapshot) => {
    if (snap.planId) {
      setPlanId(snap.planId);
    }
    setUserId(snap.userId);
    setClientAuthResolved(true);
    setPlanResting(snap.planResting);
    setProgressMap(snap.progressMap);
    setPlanProgressByKey(snap.planProgressByKey);
    setActiveCustomSchedule(snap.activeCustomSchedule);
    setActiveCirclePlan(snap.activeCirclePlan);
    setUpdates(snap.updates);
    setLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void fetchHomeSnapshot()
      .then((snap) => {
        if (!cancelled) {
          applySnapshot(snap);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setClientAuthResolved(true);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [applySnapshot]);

  useEffect(() => {
    if (!userId) return;
    const supabase = createClient();
    let cancelled = false;
    let requestId = 0;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    const runRefresh = () => {
      const currentReqId = ++requestId;
      void fetchHomeSnapshot()
        .then((snap) => {
          if (!cancelled && currentReqId === requestId) {
            applySnapshot(snap);
          }
        })
        .catch(() => {});
    };

    const refreshSnapshot = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(runRefresh, 280);
    };

    const channel = supabase
      .channel(`home-updates-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        refreshSnapshot
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "user_read_states",
          filter: `user_id=eq.${userId}`,
        },
        refreshSnapshot
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "friendships" },
        refreshSnapshot
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        (payload) => {
          const row = payload.new as { sender_id?: string };
          if (row.sender_id !== userId) {
            refreshSnapshot();
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "prayer_requests" },
        refreshSnapshot
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "circle_docs" },
        refreshSnapshot
      )
      .subscribe();

    window.addEventListener("focus", refreshSnapshot);

    return () => {
      cancelled = true;
      if (debounceTimer) clearTimeout(debounceTimer);
      window.removeEventListener("focus", refreshSnapshot);
      supabase.removeChannel(channel);
    };
  }, [userId, applySnapshot]);

  async function togglePhysicalBible(
    book: string,
    chapter: number,
    source: DailyReadingSource
  ) {
    if (!userId || busyKey !== null) return;
    const key = chapterKey(book, chapter);
    setBusyKey(key);
    const supabase = createClient();

    const activePersonalPlanKey = activeCustomSchedule
      ? makePlanKey("custom", activeCustomSchedule.id)
      : makePlanKey("preset", planId);
    const activeCirclePlanKey = activeCirclePlan?.circleId
      ? makePlanKey("circle", activeCirclePlan.circleId)
      : null;

    const personalSet =
      planProgressByKey.get(activePersonalPlanKey) ?? new Set<string>();
    const circleSet = activeCirclePlanKey
      ? (planProgressByKey.get(activeCirclePlanKey) ?? new Set<string>())
      : null;

    const isCheckedInPlan =
      source === "circle"
        ? Boolean(circleSet?.has(key))
        : source === "both"
          ? personalSet.has(key) && Boolean(circleSet?.has(key))
          : personalSet.has(key);

    try {
      if (isCheckedInPlan) {
        const planKeysToDelete: string[] = [];
        if (
          source !== "circle" &&
          !planResting &&
          effectiveSequence.some((c) => chapterKey(c.book, c.chapter) === key)
        ) {
          planKeysToDelete.push(activePersonalPlanKey);
        }
        if (
          source !== "personal" &&
          activeCirclePlanKey &&
          circleSequence.some((c) => chapterKey(c.book, c.chapter) === key)
        ) {
          planKeysToDelete.push(activeCirclePlanKey);
        }

        if (planKeysToDelete.length === 0) return;

        const { error: deleteError } = await supabase
          .from("plan_chapter_progress")
          .delete()
          .eq("user_id", userId)
          .in("plan_key", planKeysToDelete)
          .eq("book", book)
          .eq("chapter", chapter);

        if (deleteError) return;

        setPlanProgressByKey((prev) => {
          const next = new Map(prev);
          for (const pk of planKeysToDelete) {
            const cur = next.get(pk);
            if (cur) {
              const copy = new Set(cur);
              copy.delete(key);
              next.set(pk, copy);
            }
          }
          return next;
        });
        setRecentlyCompletedKeys((prev) => {
          if (!prev.has(key)) return prev;
          const nextSet = new Set(prev);
          nextSet.delete(key);
          return nextSet;
        });
      } else {
        const nowIso = new Date().toISOString();
        const planKeysToUpsert: string[] = [];
        if (
          !planResting &&
          effectiveSequence.some((c) => chapterKey(c.book, c.chapter) === key)
        ) {
          planKeysToUpsert.push(activePersonalPlanKey);
        }
        if (
          activeCirclePlanKey &&
          circleSequence.some((c) => chapterKey(c.book, c.chapter) === key)
        ) {
          planKeysToUpsert.push(activeCirclePlanKey);
        }

        const wasPersonalComplete = computePlanProgress(
          effectiveSequence,
          personalSet
        ).isComplete;
        const wasCircleComplete =
          activeCirclePlanKey && circleSet
            ? computePlanProgress(circleSequence, circleSet).isComplete
            : false;

        const [rpRes, pcpRes] = await Promise.all([
          supabase.from("reading_progress").upsert(
            {
              user_id: userId,
              book,
              chapter,
              read_in_physical_bible: true,
              completed_at: nowIso,
            },
            { onConflict: "user_id,book,chapter" }
          ),
          planKeysToUpsert.length > 0
            ? supabase.from("plan_chapter_progress").upsert(
                planKeysToUpsert.map((pk) => ({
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

        setProgressMap((prev) => {
          const next = new Map(prev);
          next.set(key, { book, chapter, read_in_physical_bible: true });
          return next;
        });

        setPlanProgressByKey((prev) => {
          const next = new Map(prev);
          for (const pk of planKeysToUpsert) {
            const copy = new Set(next.get(pk) ?? []);
            copy.add(key);
            next.set(pk, copy);
          }
          return next;
        });
        setRecentlyCompletedKeys((prev) => new Set(prev).add(key));

        const nextPersonalSet = new Set(personalSet);
        if (planKeysToUpsert.includes(activePersonalPlanKey)) {
          nextPersonalSet.add(key);
        }
        const nextCircleSet = new Set(circleSet ?? []);
        if (
          activeCirclePlanKey &&
          planKeysToUpsert.includes(activeCirclePlanKey)
        ) {
          nextCircleSet.add(key);
        }

        // Record completion archive if this chapter finished 100% of a plan
        const newlyCompletedPlans: Array<{
          planKey: string;
          title: string;
          totalChapters: number;
        }> = [];
        if (
          !wasPersonalComplete &&
          planKeysToUpsert.includes(activePersonalPlanKey) &&
          computePlanProgress(effectiveSequence, nextPersonalSet).isComplete
        ) {
          newlyCompletedPlans.push({
            planKey: activePersonalPlanKey,
            title: activeCustomSchedule?.title || activePlan.title,
            totalChapters: effectiveSequence.length,
          });
        }
        if (
          activeCirclePlanKey &&
          activeCirclePlan &&
          !wasCircleComplete &&
          planKeysToUpsert.includes(activeCirclePlanKey) &&
          computePlanProgress(circleSequence, nextCircleSet).isComplete
        ) {
          newlyCompletedPlans.push({
            planKey: activeCirclePlanKey,
            title: activeCirclePlan.title,
            totalChapters: circleSequence.length,
          });
        }

        for (const completedPlan of newlyCompletedPlans) {
          const planSeq =
            completedPlan.planKey === activePersonalPlanKey
              ? effectiveSequence
              : circleSequence;
          const seqKeySet = new Set(
            planSeq.map((c) => chapterKey(c.book, c.chapter))
          );
          const [{ data: latestComp }, { data: planRows }] = await Promise.all([
            supabase
              .from("plan_completions")
              .select("completed_at")
              .eq("user_id", userId)
              .eq("plan_key", completedPlan.planKey)
              .order("completed_at", { ascending: false })
              .limit(1)
              .maybeSingle(),
            supabase
              .from("plan_chapter_progress")
              .select("book, chapter, completed_at")
              .eq("user_id", userId)
              .eq("plan_key", completedPlan.planKey)
              .order("completed_at", { ascending: true }),
          ]);
          const earliestOther = (planRows || []).find(
            (r) =>
              seqKeySet.has(chapterKey(r.book, r.chapter)) &&
              !(r.book === book && r.chapter === chapter)
          )?.completed_at;
          if (
            shouldRecordPlanCompletion({
              latestCompletionAt: latestComp?.completed_at,
              earliestOtherChapterAt: earliestOther,
            })
          ) {
            await supabase.from("plan_completions").insert({
              user_id: userId,
              plan_key: completedPlan.planKey,
              plan_title: completedPlan.title,
              total_chapters: completedPlan.totalChapters,
              completed_at: nowIso,
            });
          }
        }
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRestartActivePlan() {
    if (!userId || planActionBusy) return;
    setPlanActionBusy(true);
    try {
      const activePersonalPlanKey = activeCustomSchedule
        ? makePlanKey("custom", activeCustomSchedule.id)
        : makePlanKey("preset", planId);
      const supabase = createClient();
      const [delRes, profRes] = await Promise.all([
        supabase
          .from("plan_chapter_progress")
          .delete()
          .eq("user_id", userId)
          .eq("plan_key", activePersonalPlanKey),
        supabase
          .from("profiles")
          .update({ plan_resting: false })
          .eq("id", userId),
      ]);
      if (delRes.error || profRes.error) return;
      setPlanResting(false);
      setPlanProgressByKey((prev) => {
        const next = new Map(prev);
        next.delete(activePersonalPlanKey);
        return next;
      });
      setRecentlyCompletedKeys(new Set());
    } finally {
      setPlanActionBusy(false);
    }
  }

  async function handleRestForNow() {
    if (!userId || planActionBusy) return;
    setPlanActionBusy(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("profiles")
        .update({ plan_resting: true })
        .eq("id", userId);
      if (error) return;
      setPlanResting(true);
    } finally {
      setPlanActionBusy(false);
    }
  }

  async function handleDismissPlanUpdate(updateId: string) {
    if (typeof window !== "undefined") {
      localStorage.setItem(`dismissed_plan_update_${updateId}`, "1");
    }
    setUpdates((prev) => prev.filter((u) => u.id !== updateId));
    if (!userId) return;
    const supabase = createClient();
    await supabase.from("user_read_states").upsert(
      {
        user_id: userId,
        scope_type: "circle_plan_update",
        scope_id: updateId,
        last_read_at: new Date().toISOString(),
      },
      { onConflict: "user_id,scope_type,scope_id" }
    );
  }

  async function handleMarkCircleActivityRead(circleId: string) {
    const nowIso = new Date().toISOString();
    if (typeof window !== "undefined") {
      localStorage.setItem(`circle_room_last_read_${circleId}`, nowIso);
    }
    setUpdates((prev) => prev.filter((u) => u.id !== `circle-${circleId}`));
    if (!userId) return;
    const supabase = createClient();
    await supabase.from("user_read_states").upsert(
      {
        user_id: userId,
        scope_type: "circle_activity",
        scope_id: circleId,
        last_read_at: nowIso,
      },
      { onConflict: "user_id,scope_type,scope_id" }
    );
  }

  async function handleReadNotification(notificationId: string) {
    setUpdates((prev) =>
      prev.filter((u) => u.id !== `notif-${notificationId}`)
    );
    if (!userId) return;
    const supabase = createClient();
    await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", notificationId)
      .eq("user_id", userId);
  }

  async function handleDismissNotification(notificationId: string) {
    setUpdates((prev) =>
      prev.filter((u) => u.id !== `notif-${notificationId}`)
    );
    if (!userId) return;
    const supabase = createClient();
    await supabase
      .from("notifications")
      .update({ dismissed_at: new Date().toISOString() })
      .eq("id", notificationId)
      .eq("user_id", userId);
  }

  async function handleMarkAllRead() {
    if (!userId) return;
    const nowIso = new Date().toISOString();
    const notifIds = updates
      .filter((u): u is GranularNotificationUpdate => u.kind === "notification")
      .map((u) => u.notificationId);
    const circleActivityIds = updates
      .filter((u): u is CircleActivityUpdate => u.kind === "circle-activity")
      .map((u) => u.circleId);

    for (const cid of circleActivityIds) {
      if (typeof window !== "undefined") {
        localStorage.setItem(`circle_room_last_read_${cid}`, nowIso);
      }
    }

    setUpdates((prev) =>
      prev.filter(
        (u) => u.kind !== "notification" && u.kind !== "circle-activity"
      )
    );

    const supabase = createClient();
    await Promise.all([
      notifIds.length > 0
        ? supabase
            .from("notifications")
            .update({ read_at: nowIso })
            .in("id", notifIds)
            .eq("user_id", userId)
        : Promise.resolve(),
      circleActivityIds.length > 0
        ? supabase.from("user_read_states").upsert(
            circleActivityIds.map((cid) => ({
              user_id: userId,
              scope_type: "circle_activity" as const,
              scope_id: cid,
              last_read_at: nowIso,
            })),
            { onConflict: "user_id,scope_type,scope_id" }
          )
        : Promise.resolve(),
    ]);
  }

  function handleJoinCirclePlanUpdate(u: CirclePlanUpdate) {
    const parsed = u.planId ? parseSharedPlan(u.planId) : null;
    if (parsed) {
      setActiveCirclePlan(
        parsed.kind === "preset"
          ? {
              id: `circle-${u.circleId}`,
              title: parsed.preset.title,
              presetId: parsed.preset.id,
              books: [],
              chaptersPerDay: parsed.preset.dailyTargetCount,
              restDays: [],
              source: "circle",
              circleId: u.circleId,
              circleName: u.circleName,
              startDate: formatLocalDateKey(),
            }
          : {
              id: `circle-${u.circleId}`,
              title: parsed.custom.title,
              presetId: null,
              books: parsed.custom.books,
              chaptersPerDay: parsed.custom.chaptersPerDay,
              restDays: parsed.custom.restDays,
              source: "circle",
              circleId: u.circleId,
              circleName: u.circleName,
              startDate: formatLocalDateKey(),
            }
      );
      if (typeof window !== "undefined") {
        localStorage.setItem("active_circle_id", u.circleId);
      }
    }
    handleDismissPlanUpdate(u.id);
  }

  async function handleRestoreCirclePlanUpdate(u: CirclePlanUpdate) {
    if (!canRestorePreviousPlan(u)) return;
    const restoredStartDate = u.previousPlanId ? formatLocalDateKey() : null;
    const supabase = createClient();
    const { error } = await supabase
      .from("circles")
      .update({
        shared_plan_id: u.previousPlanId,
        shared_plan_start_date: restoredStartDate,
      })
      .eq("id", u.circleId);

    if (error) return;

    if (userId) {
      await supabase.from("circle_plan_updates").insert({
        circle_id: u.circleId,
        actor_id: userId,
        plan_id: u.previousPlanId,
        plan_title: u.previousPlanTitle,
        previous_plan_id: u.planId,
        previous_plan_title: u.planTitle,
      });
    }

    if (activeCirclePlan?.circleId === u.circleId) {
      const parsed = u.previousPlanId ? parseSharedPlan(u.previousPlanId) : null;
      if (!parsed) {
        setActiveCirclePlan(null);
      } else {
        setActiveCirclePlan(
          parsed.kind === "preset"
            ? {
                id: `circle-${u.circleId}`,
                title: parsed.preset.title,
                presetId: parsed.preset.id,
                books: [],
                chaptersPerDay: parsed.preset.dailyTargetCount,
                restDays: [],
                source: "circle",
                circleId: u.circleId,
                circleName: u.circleName,
                startDate: restoredStartDate,
              }
            : {
                id: `circle-${u.circleId}`,
                title: parsed.custom.title,
                presetId: null,
                books: parsed.custom.books,
                chaptersPerDay: parsed.custom.chaptersPerDay,
                restDays: parsed.custom.restDays,
                source: "circle",
                circleId: u.circleId,
                circleName: u.circleName,
                startDate: restoredStartDate,
              }
        );
      }
    }
    handleDismissPlanUpdate(u.id);
  }

  const activePlan: ReadingPlanPreset =
    READING_PLAN_PRESETS.find((p) => p.id === planId) ||
    READING_PLAN_PRESETS[0];

  const effectiveSequence: ChapterRef[] =
    activeCustomSchedule && activeCustomSchedule.schedule_items.length > 0
      ? getScheduleSequence(activeCustomSchedule.schedule_items)
      : activePlan.sequence;

  const activePersonalPlanKey = activeCustomSchedule
    ? makePlanKey("custom", activeCustomSchedule.id)
    : makePlanKey("preset", planId);
  const activeCirclePlanKey = activeCirclePlan?.circleId
    ? makePlanKey("circle", activeCirclePlan.circleId)
    : null;

  const personalPlanCompletedKeys =
    planProgressByKey.get(activePersonalPlanKey) ?? new Set<string>();
  const circlePlanCompletedKeys = activeCirclePlanKey
    ? (planProgressByKey.get(activeCirclePlanKey) ?? new Set<string>())
    : new Set<string>();

  const circleSequence: ChapterRef[] = activeCirclePlan
    ? resolveUnifiedPlanSequence(activeCirclePlan)
    : [];

  const personalProgress = computePlanProgress(
    effectiveSequence,
    personalPlanCompletedKeys
  );
  const pct = planResting ? 0 : personalProgress.pct;
  const isPersonalPlanComplete = !planResting && personalProgress.isComplete;

  const personalRest = Boolean(
    activeCustomSchedule && isRestDay(activeCustomSchedule.rest_days)
  );
  const circleSchedule = activeCirclePlan
    ? getScheduledCircleReading({
        sequence: circleSequence,
        chaptersPerDay: activeCirclePlan.chaptersPerDay,
        restDays: activeCirclePlan.restDays,
        startDate: activeCirclePlan.startDate,
      })
    : null;
  const circleRest = circleSchedule?.status === "rest";
  const isCirclePlanComplete = circleSchedule?.status === "completed";
  const isCirclePlanUpcoming = circleSchedule?.status === "upcoming";

  const personalChapters =
    planResting || personalRest || isPersonalPlanComplete
      ? []
      : activeCustomSchedule && activeCustomSchedule.schedule_items.length > 0
        ? activeCustomSchedule.schedule_items.flatMap((slot) => {
            const seq = resolveTrackSequence(slot.track);
            if (computePlanProgress(seq, personalPlanCompletedKeys).isComplete) {
              return [];
            }
            return getNextUnreadChapters(
              seq,
              personalPlanCompletedKeys,
              slot.chaptersPerDay || 1,
              recentlyCompletedKeys
            ).map((ch) => ({ ...ch, timeOfDay: slot.timeOfDay }));
          })
        : getNextUnreadChapters(
            activePlan.sequence,
            personalPlanCompletedKeys,
            activePlan.dailyTargetCount,
            recentlyCompletedKeys
          );

  const circleChapters =
    circleSchedule?.status === "reading" ? circleSchedule.chapters : [];

  const combinedReadings = combineDailyReadings(
    personalChapters,
    circleChapters,
    activeCirclePlan?.circleName
  );
  const safeReadingIdx = Math.min(
    activeReadingIdx,
    Math.max(0, combinedReadings.length - 1)
  );

  function handleCarouselScroll() {
    const el = carouselRef.current;
    if (!el || el.clientWidth === 0) return;
    const nextIdx = Math.round(el.scrollLeft / el.clientWidth);
    const clamped = Math.max(0, Math.min(nextIdx, combinedReadings.length - 1));
    if (clamped !== activeReadingIdx) {
      setActiveReadingIdx(clamped);
    }
  }

  function scrollToReading(idx: number) {
    const el = carouselRef.current;
    if (!el) return;
    el.scrollTo({
      left: idx * el.clientWidth,
      behavior: "smooth",
    });
    setActiveReadingIdx(idx);
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#1F2937] pb-24">
      <Navbar
        variant="home"
        initialUserId={initialUserId}
        initialDisplayName={initialDisplayName}
        initialAvatarUrl={initialAvatarUrl}
      />

      <main className="flex-1 max-w-xl w-full mx-auto px-5 py-6 space-y-6">
        {/* Top Row: Subtle Plan Pill */}
        <div className="flex items-center justify-end">
          <Link
            href="/plans"
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F4F1EA] hover:bg-[#EAE5DA] border border-[#E6E1D6] text-xs font-medium text-[#1F2937] transition-colors"
          >
            <SlidersHorizontal className="w-3 h-3 text-[#4A6B5D]" />
            <span>Plans</span>
          </Link>
        </div>

        {/* Warm Central Illustration / Progress Emblem */}
        <div className="flex flex-col items-center text-center pt-1 pb-1">
          <div className="relative w-32 h-32 flex items-center justify-center">
            <svg className="w-32 h-32 -rotate-90" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r="42"
                stroke="var(--paper-border)"
                strokeWidth="6"
                fill="var(--paper-card)"
              />
              <circle
                cx="50"
                cy="50"
                r="42"
                stroke="var(--sage-600)"
                strokeWidth="6"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={264}
                strokeDashoffset={264 - (264 * pct) / 100}
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <svg
                className="w-11 h-11 text-[#4A6B5D]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
              >
                <path
                  d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>
        </div>

        {/* Combined Personal & Circle Daily Readings Carousel */}
        <section className="bg-white border border-[#E6E1D6] rounded-2xl p-4 space-y-2.5 shadow-2xs">
          {combinedReadings.length === 0 && isPersonalPlanComplete ? (
            <div className="text-center py-2 space-y-3">
              <span className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-[#EBF1EE] text-[#4A6B5D] mx-auto">
                <Award className="w-5 h-5" />
              </span>
              <div>
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#4A6B5D]">
                  Plan Completed
                </span>
                <h2 className="font-editorial text-xl font-semibold text-[#1F2937] mt-0.5">
                  {activeCustomSchedule?.title || activePlan.title}
                </h2>
                <p className="text-xs text-[#6B7280] mt-1 max-w-sm mx-auto">
                  You&apos;ve read all {effectiveSequence.length} chapters in this
                  plan. Take a quiet breath, pick your next rhythm, or restart
                  fresh whenever you&apos;re ready.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <Link
                  href="/plans"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4A6B5D] hover:bg-[#3D5A4E] text-white text-xs font-medium transition-colors"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Choose next plan</span>
                </Link>
                <button
                  type="button"
                  disabled={planActionBusy}
                  onClick={handleRestartActivePlan}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F4F1EA] hover:bg-[#EAE5DA] border border-[#E6E1D6] text-xs font-medium text-[#1F2937] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#4A6B5D]" />
                  <span>Restart plan</span>
                </button>
                <button
                  type="button"
                  disabled={planActionBusy}
                  onClick={handleRestForNow}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-transparent hover:bg-[#F4F1EA] text-xs font-medium text-[#6B7280] transition-colors cursor-pointer"
                >
                  <PauseCircle className="w-3.5 h-3.5" />
                  <span>Rest for now</span>
                </button>
              </div>
            </div>
          ) : combinedReadings.length === 0 && planResting ? (
            <div className="text-center py-2 space-y-3">
              <span className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-[#EBF1EE] text-[#4A6B5D] mx-auto">
                <PauseCircle className="w-5 h-5" />
              </span>
              <div>
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#4A6B5D]">
                  Resting from Plans
                </span>
                <h2 className="font-editorial text-xl font-semibold text-[#1F2937] mt-0.5">
                  Read at Your Own Rhythm
                </h2>
                <p className="text-xs text-[#6B7280] mt-1 max-w-sm mx-auto">
                  Your saved plans and progress are waiting whenever you want to
                  pick them back up.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <Link
                  href="/reader"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4A6B5D] hover:bg-[#3D5A4E] text-white text-xs font-medium transition-colors"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Open Reader Freely</span>
                </Link>
                <Link
                  href="/plans"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F4F1EA] hover:bg-[#EAE5DA] border border-[#E6E1D6] text-xs font-medium text-[#1F2937] transition-colors"
                >
                  <span>Choose a plan</span>
                </Link>
              </div>
            </div>
          ) : combinedReadings.length === 0 && !personalRest && !circleRest && isCirclePlanComplete ? (
            <div className="text-center py-2 space-y-3">
              <span className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-[#EBF1EE] text-[#4A6B5D] mx-auto">
                <Award className="w-5 h-5" />
              </span>
              <div>
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#4A6B5D]">
                  Circle Plan Finished
                </span>
                <h2 className="font-editorial text-xl font-semibold text-[#1F2937] mt-0.5">
                  {activeCirclePlan?.title || "Shared Circle Plan"}
                </h2>
                <p className="text-xs text-[#6B7280] mt-1 max-w-sm mx-auto">
                  <strong>{activeCirclePlan?.circleName || "Your Circle"}</strong>{" "}
                  has finished this reading plan. Open the Reader freely or pick
                  your next plan together.
                </p>
              </div>
              <div className="pt-1">
                <Link
                  href="/reader"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F4F1EA] hover:bg-[#EAE5DA] border border-[#E6E1D6] text-xs font-medium text-[#1F2937]"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#4A6B5D]" />
                  <span>Open Reader Freely</span>
                </Link>
              </div>
            </div>
          ) : combinedReadings.length === 0 && !personalRest && !circleRest && isCirclePlanUpcoming && circleSchedule ? (
            <div className="text-center py-2 space-y-3">
              <span className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-[#EBF1EE] text-[#4A6B5D] mx-auto">
                <BookOpen className="w-5 h-5" />
              </span>
              <div>
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#4A6B5D]">
                  Circle Plan Upcoming
                </span>
                <h2 className="font-editorial text-xl font-semibold text-[#1F2937] mt-0.5">
                  Starts {formatShortCalendarDate(circleSchedule.startDateKey)}
                </h2>
                <p className="text-xs text-[#6B7280] mt-1 max-w-sm mx-auto">
                  <strong>{activeCirclePlan?.circleName || "Your Circle"}</strong>{" "}
                  will begin <strong>{activeCirclePlan?.title}</strong> together
                  on {formatShortCalendarDate(circleSchedule.startDateKey)}.
                </p>
              </div>
              <div className="pt-1">
                <Link
                  href="/reader"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F4F1EA] hover:bg-[#EAE5DA] border border-[#E6E1D6] text-xs font-medium text-[#1F2937]"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#4A6B5D]" />
                  <span>Open Reader Freely</span>
                </Link>
              </div>
            </div>
          ) : combinedReadings.length === 0 ? (
            <div className="text-center py-2 space-y-2">
              <span className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-[#EBF1EE] text-[#4A6B5D] mx-auto">
                <Sparkles className="w-5 h-5" />
              </span>
              <div>
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#4A6B5D]">
                  Sabbath Rest Day
                </span>
                <h2 className="font-editorial text-xl font-semibold text-[#1F2937] mt-0.5">
                  Resting in Grace Today
                </h2>
                <p className="text-xs text-[#6B7280] mt-1 max-w-sm mx-auto">
                  No chapters are scheduled today in{" "}
                  <strong>
                    {activeCustomSchedule?.title ||
                      activeCirclePlan?.title ||
                      activePlan.title}
                  </strong>
                  . Pause, reflect, or open the Reader freely whenever you wish.
                </p>
              </div>
              <div className="pt-1">
                <Link
                  href="/reader"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F4F1EA] hover:bg-[#EAE5DA] border border-[#E6E1D6] text-xs font-medium text-[#1F2937]"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#4A6B5D]" />
                  <span>Open Reader Freely</span>
                </Link>
              </div>
            </div>
          ) : (
            <>
              {isPersonalPlanComplete && (
                <div className="rounded-xl bg-[#EBF1EE]/70 border border-[#CFE0D6] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Award className="w-4 h-4 text-[#4A6B5D] shrink-0" />
                    <span className="text-xs text-[#1F2937] truncate">
                      Finished <strong>{activeCustomSchedule?.title || activePlan.title}</strong>!
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Link
                      href="/plans"
                      className="px-2.5 py-1 rounded-lg bg-[#4A6B5D] hover:bg-[#3D5A4E] text-white text-[11px] font-medium transition-colors"
                    >
                      Next plan
                    </Link>
                    <button
                      type="button"
                      disabled={planActionBusy}
                      onClick={handleRestartActivePlan}
                      className="px-2.5 py-1 rounded-lg bg-white border border-[#CFE0D6] hover:bg-[#F4F1EA] text-[11px] font-medium text-[#1F2937] transition-colors cursor-pointer"
                    >
                      Restart
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#4A6B5D]">
                  Today&apos;s Reading
                </span>
              </div>

              <div
                ref={carouselRef}
                onScroll={handleCarouselScroll}
                className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar"
              >
                {combinedReadings.map((item) => {
                  const key = chapterKey(item.book, item.chapter);
                  const checked =
                    item.source === "circle"
                      ? circlePlanCompletedKeys.has(key)
                      : item.source === "both"
                        ? personalPlanCompletedKeys.has(key) &&
                          circlePlanCompletedKeys.has(key)
                        : personalPlanCompletedKeys.has(key);
                  const sourceLabel =
                    item.source === "both"
                      ? `Personal · ${item.circleName || "Circle"}`
                      : item.source === "circle"
                        ? item.circleName || "Circle"
                        : "Personal";

                  return (
                    <div
                      key={key}
                      className="w-full shrink-0 snap-start space-y-2.5"
                    >
                      <div className="space-y-0.5">
                        <p className="text-[11px] font-medium text-[#6B7280] truncate">
                          {sourceLabel}
                          {item.timeOfDay ? ` · ${item.timeOfDay}` : ""}
                        </p>
                        <h2 className="font-editorial text-xl font-semibold text-[#1F2937] truncate">
                          {item.book} {item.chapter}
                        </h2>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <Link
                          href={`/reader?book=${encodeURIComponent(
                            item.book
                          )}&chapter=${item.chapter}`}
                          className="py-2 px-3 rounded-xl bg-[#4A6B5D] hover:bg-[#3D5A4E] text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>Read in App</span>
                        </Link>
                        {!authResolved ? (
                          <span
                            aria-hidden="true"
                            className="w-full h-[34px] rounded-xl border border-[#E6E1D6] bg-[#F4F1EA] animate-pulse"
                          />
                        ) : userId ? (
                          <button
                            type="button"
                            disabled={busyKey === key}
                            onClick={() =>
                              togglePhysicalBible(
                                item.book,
                                item.chapter,
                                item.source
                              )
                            }
                            title="Mark chapter as read using your physical Bible"
                            className={`py-2 px-3 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                              checked
                                ? "bg-[#EBF1EE] border-[#CFE0D6] text-[#3D5A4E]"
                                : "bg-transparent border-[#E6E1D6] text-[#6B7280] hover:bg-[#F4F1EA] hover:text-[#1F2937]"
                            }`}
                          >
                            {checked ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>Completed</span>
                              </>
                            ) : (
                              <>
                                <BookMarked className="w-3.5 h-3.5" />
                                <span>Physical Bible</span>
                              </>
                            )}
                          </button>
                        ) : (
                          <Link
                            href="/login"
                            className="py-2.5 px-3 rounded-xl border border-[#E6E1D6] bg-transparent text-[#1F2937] hover:bg-[#F4F1EA] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <span>Sign In</span>
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {combinedReadings.length > 1 && (
                <div
                  className="flex items-center justify-center gap-1.5 pt-0.5"
                  role="tablist"
                  aria-label="Daily readings"
                >
                  {combinedReadings.map((item, idx) => {
                    const active = idx === safeReadingIdx;
                    return (
                      <button
                        key={chapterKey(item.book, item.chapter)}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        aria-label={`${item.book} ${item.chapter}`}
                        onClick={() => scrollToReading(idx)}
                        className={`h-1.5 rounded-full transition-all cursor-pointer ${
                          active
                            ? "w-4 bg-[var(--sage-600)]"
                            : "w-1.5 bg-[var(--paper-border)] hover:bg-[#6B7280]/50"
                        }`}
                      />
                    );
                  })}
                </div>
              )}
            </>
          )}
        </section>

        {/* Unified In-App Updates & Notifications Feed */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              Updates
            </span>
            {updates.some(
              (u) => u.kind === "notification" || u.kind === "circle-activity"
            ) && (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                className="text-[11px] font-medium text-[#4A6B5D] hover:underline cursor-pointer"
              >
                Mark all read
              </button>
            )}
          </div>

          {loading ? (
            <div className="p-6 bg-white border border-[#E6E1D6] rounded-2xl flex items-center justify-center text-xs text-[#6B7280]">
              <Loader2 className="w-4 h-4 animate-spin mr-2" />
              Loading updates...
            </div>
          ) : updates.length === 0 ? (
            <div className="bg-white border border-[#E6E1D6] rounded-2xl p-5 text-center space-y-2">
              <OliveBranchMark className="w-7 h-7 text-[#4A6B5D] mx-auto opacity-80" />
              <div className="flex items-center justify-center gap-2 text-xs text-[#6B7280]">
                <span>Quiet for now</span>
                <span>·</span>
                <Link
                  href="/social"
                  className="text-[#4A6B5D] font-medium inline-flex items-center gap-1 hover:underline"
                >
                  <span>Social</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {updates.map((u) =>
                u.kind === "friend-request" ? (
                  <Link
                    key={u.id}
                    href={`/members/${u.requesterId}`}
                    className="w-full bg-white border border-[#E6E1D6] rounded-2xl p-3 flex items-center justify-between gap-3 hover:opacity-95 transition-all shadow-2xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative shrink-0">
                        <div className="w-10 h-10 rounded-full overflow-hidden bg-[#DDE6E1] text-[#4A6B5D] flex items-center justify-center text-xs font-semibold">
                          {u.avatarUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={u.avatarUrl}
                              alt={u.actorName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            getInitials(u.actorName)
                          )}
                        </div>
                        <span className="absolute top-0 right-0 w-2.5 h-2.5 rounded-full bg-[#4A6B5D] ring-2 ring-white dark:ring-[#1E1E1C]" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#1F2937] truncate">
                          {u.actorName.split(" ")[0]} · Friend request
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-[#6B7280] shrink-0" />
                  </Link>
                ) : u.kind === "friend-dm" ? (
                  <Link
                    key={u.id}
                    href={`/dm/${u.friendshipId}`}
                    className="w-full bg-white border border-[#E6E1D6] rounded-2xl p-3 flex items-center justify-between gap-3 hover:opacity-95 transition-all shadow-2xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative shrink-0">
                        <div className="w-10 h-10 rounded-full overflow-hidden bg-[#DDE6E1] text-[#4A6B5D] flex items-center justify-center text-xs font-semibold">
                          {u.avatarUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={u.avatarUrl}
                              alt={u.actorName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            getInitials(u.actorName)
                          )}
                        </div>
                        {u.unread && (
                          <span className="absolute top-0 right-0 w-2.5 h-2.5 rounded-full bg-[#4A6B5D] ring-2 ring-white dark:ring-[#1E1E1C]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#1F2937] truncate">
                          {u.actorName.split(" ")[0]} sent you a direct message
                        </p>
                        <p className="text-[11px] text-[#6B7280] truncate">
                          Tap to open conversation
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-[#6B7280] shrink-0" />
                  </Link>
                ) : u.kind === "circle-plan-update" ? (
                  (() => {
                    const summary = formatPlanUpdateSummary(u);
                    return (
                      <div
                        key={u.id}
                        className="w-full bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-2xl p-3 flex items-center justify-between gap-3 shadow-2xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-full overflow-hidden bg-[#DDE6E1] text-[#4A6B5D] flex items-center justify-center font-editorial text-sm font-semibold shrink-0">
                            {u.avatarUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={u.avatarUrl}
                                alt={u.circleName}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              getInitials(u.circleName)
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#1F2937] dark:text-[#F3F2EE] truncate">
                              {summary.title}
                            </p>
                            <p className="text-[11px] text-[#6B7280] dark:text-[#A1A19A] truncate">
                              {summary.subtitle}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {u.planId && (
                            <button
                              type="button"
                              onClick={() => handleJoinCirclePlanUpdate(u)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#4A6B5D] hover:bg-[#3D5A4E] dark:bg-[#63826A] dark:hover:bg-[#7C9A82] text-white text-[11px] font-semibold transition-colors cursor-pointer"
                            >
                              Join / Switch
                            </button>
                          )}
                          {canRestorePreviousPlan(u) && (
                            <button
                              type="button"
                              onClick={() => void handleRestoreCirclePlanUpdate(u)}
                              title={
                                u.previousPlanTitle
                                  ? `Restore ${u.previousPlanTitle}`
                                  : "Restore previous state"
                              }
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-[#2C2C28] text-[11px] font-medium text-[#1F2937] dark:text-[#F3F2EE] hover:bg-[#F4F1EA] dark:hover:bg-[#252522] transition-colors cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Restore</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDismissPlanUpdate(u.id)}
                            aria-label="Dismiss plan update"
                            className="px-2 py-1.5 rounded-lg text-[11px] font-medium text-[#6B7280] dark:text-[#A1A19A] hover:text-[#1F2937] dark:hover:text-[#F3F2EE] cursor-pointer"
                          >
                            Later
                          </button>
                        </div>
                      </div>
                    );
                  })()
                ) : u.kind === "notification" ? (
                  <div
                    key={u.id}
                    className="w-full bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-2xl p-3 flex items-center justify-between gap-2 shadow-2xs"
                  >
                    <Link
                      href={u.href}
                      onClick={() =>
                        void handleReadNotification(u.notificationId)
                      }
                      className="flex items-center gap-3 min-w-0 flex-1 hover:opacity-90 transition-opacity"
                    >
                      <div className="relative shrink-0">
                        <div className="w-10 h-10 rounded-full overflow-hidden bg-[#DDE6E1] text-[#4A6B5D] flex items-center justify-center text-xs font-semibold">
                          {u.avatarUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={u.avatarUrl}
                              alt={u.actorName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            getInitials(u.actorName)
                          )}
                        </div>
                        <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] flex items-center justify-center text-[#4A6B5D]">
                          {u.notificationKind === "prayer_tap" ||
                          u.notificationKind === "prayer_update" ? (
                            <Heart className="w-2.5 h-2.5 fill-current" />
                          ) : u.notificationKind === "verse_note" ? (
                            <BookOpen className="w-2.5 h-2.5" />
                          ) : (
                            <MessageSquare className="w-2.5 h-2.5" />
                          )}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#1F2937] dark:text-[#F3F2EE] truncate">
                          {u.title}
                        </p>
                        {u.body && (
                          <p className="text-[11px] text-[#6B7280] dark:text-[#A1A19A] truncate">
                            {u.body}
                          </p>
                        )}
                      </div>
                    </Link>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void handleDismissNotification(u.notificationId)
                        }
                        aria-label="Dismiss notification"
                        className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#1F2937] dark:hover:text-[#F3F2EE] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                      <Link
                        href={u.href}
                        onClick={() =>
                          void handleReadNotification(u.notificationId)
                        }
                        aria-label="Open notification"
                        className="p-1 text-[#6B7280] hover:text-[#4A6B5D]"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                ) : (
                  <Link
                    key={u.id}
                    href={`/circles/${u.circleId}`}
                    onClick={() =>
                      void handleMarkCircleActivityRead(u.circleId)
                    }
                    className="w-full bg-[#F4F1EA] border border-[#E6E1D6] rounded-2xl p-3 flex items-center justify-between gap-3 hover:opacity-95 transition-all"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative shrink-0">
                        <div className="w-10 h-10 rounded-full overflow-hidden bg-[#DDE6E1] text-[#4A6B5D] flex items-center justify-center font-editorial text-sm font-semibold">
                          {u.avatarUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={u.avatarUrl}
                              alt={u.circleName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            getInitials(u.circleName)
                          )}
                        </div>
                        <span className="absolute top-0 right-0 w-2.5 h-2.5 rounded-full bg-[#4A6B5D] ring-2 ring-[#F4F1EA] dark:ring-[#252522]" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#1F2937] truncate">
                          {u.circleName} has new activity
                        </p>
                        <p className="text-[11px] text-[#6B7280] truncate">
                          Enter circle room
                        </p>
                      </div>
                    </div>
                    <span className="w-2 h-2 rounded-full bg-[#4A6B5D] shrink-0" />
                  </Link>
                )
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
