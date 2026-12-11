"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  Loader2,
  Settings,
} from "lucide-react";
import { getInitials } from "@/components/ui/Navbar";
import QuietPageHeader, {
  ThemeSettingsCluster,
} from "@/components/ui/QuietPageHeader";
import { createClient } from "@/lib/supabase/client";
import type { CircleInfo, CircleMemberProfile } from "@/lib/types/circle";
import CircleDocsView from "@/components/circle/CircleDocsView";
import CircleFeed from "@/components/circle/CircleFeed";
import CircleHomeView from "@/components/circle/CircleHomeView";
import CirclePrayerSection from "@/components/circle/CirclePrayerSection";
import CircleSettingsView from "@/components/circle/CircleSettingsView";

const RING_HALO_MS = 15 * 60 * 1000;

type CircleSubView = "home" | "chat" | "prayer" | "docs" | "settings";

function renderAvatar(
  name: string,
  avatarUrl: string | null | undefined,
  sizePx: number
) {
  return (
    <div
      style={{ width: sizePx, height: sizePx }}
      className="rounded-full overflow-hidden bg-[#DDE6E1] text-[#4A6B5D] flex items-center justify-center font-semibold text-xs shrink-0 select-none"
    >
      {avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={avatarUrl}
          alt={name}
          className="w-full h-full object-cover"
        />
      ) : (
        getInitials(name)
      )}
    </div>
  );
}

async function syncCircleReadState(
  userId: string,
  circleId: string,
  options: { markChat?: boolean; latestIso?: string | null } = {}
) {
  const nowMs = Date.now();
  const latestMs = options.latestIso ? new Date(options.latestIso).getTime() : 0;
  const stamp = new Date(Math.max(nowMs, latestMs)).toISOString();

  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(`circle_room_last_read_${circleId}`, stamp);
      if (options.markChat) {
        localStorage.setItem(`circle_chat_last_read_${circleId}`, stamp);
      }
    } catch {
      // Ignore storage write errors
    }
  }

  try {
    const supabase = createClient();
    await supabase.from("user_read_states").upsert(
      {
        user_id: userId,
        scope_type: "circle",
        scope_id: circleId,
        last_read_at: stamp,
      },
      { onConflict: "user_id,scope_type,scope_id" }
    );
  } catch {
    // Best-effort DB sync; localStorage fallback already updated
  }
}

export default function CircleWorkspace({
  circleId,
  initialUserId,
}: {
  circleId?: string;
  initialUserId?: string;
}) {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(initialUserId ?? null);
  const [activeCircle, setActiveCircle] = useState<CircleInfo | null>(null);
  const [members, setMembers] = useState<CircleMemberProfile[]>([]);
  const [sharedTodayIds, setSharedTodayIds] = useState<Set<string>>(new Set());
  const [ringHaloMap, setRingHaloMap] = useState<Map<string, number>>(
    new Map()
  );
  const [hasUnreadGroupChat, setHasUnreadGroupChat] = useState(false);

  const [subView, setSubView] = useState<CircleSubView>("home");
  const [loading, setLoading] = useState(true);
  const memberIdsRef = useRef<Set<string>>(new Set());

  const loadCircleRoom = useCallback(async () => {
    const supabase = createClient();
    let uid = initialUserId ?? null;
    if (!uid) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      uid = user?.id ?? null;
    }
    if (!uid) {
      setLoading(false);
      return;
    }
    setUserId(uid);

    const { data: memberships } = await supabase
      .from("circle_members")
      .select("circle_id")
      .eq("user_id", uid);

    const circleIds = (memberships || []).map((m) => m.circle_id);
    if (circleIds.length === 0) {
      setActiveCircle(null);
      setLoading(false);
      return;
    }

    const savedId =
      typeof window !== "undefined"
        ? localStorage.getItem("active_circle_id")
        : null;
    const targetId = circleId || savedId || circleIds[0];

    if (!circleIds.includes(targetId)) {
      setActiveCircle(null);
      setLoading(false);
      return;
    }

    const { data: circleRow } = await supabase
      .from("circles")
      .select(
        "id, name, invite_code, created_by, max_members, avatar_url, shared_plan_id"
      )
      .eq("id", targetId)
      .maybeSingle();

    if (!circleRow) {
      setActiveCircle(null);
      setLoading(false);
      return;
    }

    setActiveCircle(circleRow);
    if (typeof window !== "undefined") {
      localStorage.setItem("active_circle_id", circleRow.id);
    }

    const now = Date.now();
    const since24h = new Date(now - 24 * 60 * 60 * 1000).toISOString();
    const since15m = new Date(now - RING_HALO_MS).toISOString();

    const [
      { data: memberRows },
      { data: notesToday },
      { data: latestGroupMsg },
      { data: recentRings },
    ] = await Promise.all([
      supabase
        .from("circle_members")
        .select("user_id, role")
        .eq("circle_id", circleRow.id)
        .order("joined_at", { ascending: true }),
      supabase
        .from("verse_notes")
        .select("user_id")
        .contains("target_circle_ids", [circleRow.id])
        .gte("created_at", since24h),
      supabase
        .from("messages")
        .select("sender_id, created_at")
        .eq("circle_id", circleRow.id)
        .is("recipient_id", null)
        .neq("sender_id", uid)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("rings")
        .select("sender_id, recipient_id, circle_id, created_at")
        .eq("recipient_id", uid)
        .gte("created_at", since15m)
        .or(`circle_id.eq.${circleRow.id},circle_id.is.null`),
    ]);

    const memberIds = (memberRows || []).map((m) => m.user_id);
    const memberIdSet = new Set(memberIds);
    memberIdsRef.current = memberIdSet;

    const { data: profiles } =
      memberIds.length > 0
        ? await supabase
            .from("profiles")
            .select("id, display_name, avatar_url")
            .in("id", memberIds)
        : { data: [] };

    const profMap = new Map(
      (profiles || []).map((p) => [
        p.id,
        { display_name: p.display_name, avatar_url: p.avatar_url },
      ])
    );

    setMembers(
      (memberRows || []).map((m) => ({
        user_id: m.user_id,
        role: m.role,
        display_name: profMap.get(m.user_id)?.display_name || "Fellow Reader",
        avatar_url: profMap.get(m.user_id)?.avatar_url || null,
      }))
    );

    setSharedTodayIds(new Set((notesToday || []).map((n) => n.user_id)));

    const haloMap = new Map<string, number>();
    for (const r of recentRings || []) {
      const belongsToCircle =
        r.circle_id === circleRow.id ||
        (r.circle_id === null && memberIdSet.has(r.sender_id));
      if (r.recipient_id === uid && belongsToCircle) {
        const ts = new Date(r.created_at).getTime();
        if (now - ts < RING_HALO_MS && ts > (haloMap.get(r.sender_id) ?? 0)) {
          haloMap.set(r.sender_id, ts);
        }
      }
    }
    setRingHaloMap(haloMap);

    if (latestGroupMsg && typeof window !== "undefined") {
      const localChatLastRead = localStorage.getItem(
        `circle_chat_last_read_${circleRow.id}`
      );
      setHasUnreadGroupChat(
        !localChatLastRead ||
          new Date(latestGroupMsg.created_at) > new Date(localChatLastRead)
      );
    } else {
      setHasUnreadGroupChat(false);
    }

    await syncCircleReadState(uid, circleRow.id);
    setLoading(false);
  }, [circleId, initialUserId]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadCircleRoom();
    });
    return () => {
      active = false;
    };
  }, [loadCircleRoom]);

  // Clear temporary 15-minute Ring halos when they expire
  useEffect(() => {
    if (ringHaloMap.size === 0) return;
    const now = Date.now();
    const earliest = Math.min(
      ...Array.from(ringHaloMap.values()).map((ts) => ts + RING_HALO_MS - now)
    );
    const timer = setTimeout(() => {
      const cutoff = Date.now() - RING_HALO_MS;
      setRingHaloMap((prev) => {
        const next = new Map<string, number>();
        for (const [sid, ts] of prev.entries()) {
          if (ts > cutoff) next.set(sid, ts);
        }
        return next;
      });
    }, Math.max(0, earliest) + 50);
    return () => clearTimeout(timer);
  }, [ringHaloMap]);

  const subViewRef = useRef<CircleSubView>(subView);
  useEffect(() => {
    subViewRef.current = subView;
  }, [subView]);

  // Realtime updates for unread Group Chat dot, read states & Ring halos
  useEffect(() => {
    if (!activeCircle || !userId) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`circle-room-${activeCircle.id}-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `circle_id=eq.${activeCircle.id}`,
        },
        (payload) => {
          const msg = payload.new as {
            sender_id: string;
            recipient_id: string | null;
            created_at: string;
          };
          if (msg.recipient_id !== null || msg.sender_id === userId) return;
          if (subViewRef.current === "chat") {
            void syncCircleReadState(userId, activeCircle.id, {
              markChat: true,
              latestIso: msg.created_at,
            });
            setHasUnreadGroupChat(false);
          } else {
            setHasUnreadGroupChat(true);
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "rings",
          filter: `recipient_id=eq.${userId}`,
        },
        (payload) => {
          const ring = payload.new as {
            sender_id: string;
            recipient_id: string;
            circle_id?: string | null;
            created_at?: string;
          };
          const belongsToCircle =
            ring.circle_id === activeCircle.id ||
            (ring.circle_id === null &&
              memberIdsRef.current.has(ring.sender_id));
          if (ring.recipient_id === userId && belongsToCircle) {
            const ts = ring.created_at
              ? new Date(ring.created_at).getTime()
              : Date.now();
            setRingHaloMap((prev) => new Map(prev).set(ring.sender_id, ts));
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "user_read_states",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const row = payload.new as {
            scope_type?: string;
            scope_id?: string;
            last_read_at?: string;
          };
          if (
            row.scope_type === "circle" &&
            row.scope_id === activeCircle.id &&
            row.last_read_at
          ) {
            if (typeof window !== "undefined") {
              try {
                localStorage.setItem(
                  `circle_room_last_read_${activeCircle.id}`,
                  row.last_read_at
                );
              } catch {
                // Ignore storage write errors
              }
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeCircle, userId]);

  function openSubView(next: CircleSubView) {
    setSubView(next);
    if (
      activeCircle &&
      userId &&
      (next === "home" ||
        next === "chat" ||
        next === "prayer" ||
        next === "docs")
    ) {
      void syncCircleReadState(userId, activeCircle.id, {
        markChat: next === "chat",
      });
      if (next === "chat") {
        setHasUnreadGroupChat(false);
      }
    }
  }

  const activeCircleId = activeCircle?.id ?? null;
  const handleMessagesUpdated = useCallback(
    (latestCreatedAt: string | null) => {
      if (!userId || !activeCircleId) return;
      void syncCircleReadState(userId, activeCircleId, {
        markChat: true,
        latestIso: latestCreatedAt,
      });
      setHasUnreadGroupChat(false);
    },
    [userId, activeCircleId]
  );

  if (loading) {
    return (
      <div className="px-5 py-4 space-y-4">
        <QuietPageHeader backHref="/social" backLabel="Back to Social" />
        <div className="p-8 bg-white border border-[#E6E1D6] rounded-2xl flex items-center justify-center text-xs text-[#6B7280]">
          <Loader2 className="w-4 h-4 animate-spin mr-2" />
          Opening Circle room...
        </div>
      </div>
    );
  }

  if (!activeCircle) {
    return (
      <div className="px-5 py-4 space-y-4">
        <QuietPageHeader backHref="/social" backLabel="Back to Social" />
        <div className="bg-white border border-[#E6E1D6] rounded-2xl p-6 text-center space-y-3">
          <p className="font-editorial text-xl font-medium text-[#1F2937]">
            Circle Not Found
          </p>
          <p className="text-xs text-[#6B7280]">
            You may not be a member of this circle yet.
          </p>
          <Link
            href="/social"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#4A6B5D] hover:bg-[#3D5A4E] text-white text-xs font-medium transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Back to Social</span>
          </Link>
        </div>
      </div>
    );
  }

  const isChatView = subView === "chat";
  const topTabs: { id: Exclude<CircleSubView, "settings">; label: string }[] = [
    { id: "home", label: "Home" },
    { id: "chat", label: "Chat" },
    { id: "prayer", label: "Prayer" },
    { id: "docs", label: "Docs" },
  ];

  return (
    <div
      className={
        isChatView
          ? "h-[calc(100dvh-4.5rem-env(safe-area-inset-bottom))] flex flex-col relative overflow-hidden"
          : "px-5 py-4 space-y-4 relative"
      }
    >
      {/* Quiet Circle Header + Underline Top Tab Bar — hidden in Group Chat to avoid double header */}
      {!isChatView && (
        <div className="space-y-2 shrink-0">
          <header className="flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2.5 min-w-0">
              <Link
                href="/social"
                aria-label="Back to Social"
                title="Back to Social"
                className="w-8 h-8 rounded-xl bg-[#F4F1EA] hover:bg-[#EAE5DA] border border-[#E6E1D6] flex items-center justify-center text-[#4A6B5D] shrink-0 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </Link>

              {renderAvatar(activeCircle.name, activeCircle.avatar_url, 36)}

              <div className="min-w-0">
                <h1 className="font-editorial text-[20px] leading-tight font-medium text-[#1F2937] tracking-tight truncate">
                  {activeCircle.name}
                </h1>
                <p className="text-[11px] text-[#6B7280]">
                  {members.length} of {activeCircle.max_members} members
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  openSubView(subView === "settings" ? "home" : "settings")
                }
                aria-label="Circle Settings"
                title="Circle Settings"
                className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                  subView === "settings"
                    ? "bg-[#EBF1EE] border-[#CFE0D6] text-[#4A6B5D]"
                    : "bg-[#F4F1EA] hover:bg-[#EAE5DA] border-[#E6E1D6] text-[#4A6B5D]"
                }`}
              >
                <Settings className="w-4 h-4" />
              </button>
              <ThemeSettingsCluster />
            </div>
          </header>

          {/* Underline Top Tab Bar (Home · Chat · Prayer · Docs) */}
          <nav
            aria-label="Circle sections"
            className="flex items-center gap-5 border-b border-[#E6E1D6]"
          >
            {topTabs.map((tab) => {
              const active = subView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => openSubView(tab.id)}
                  className={`relative py-2.5 text-xs border-b-2 -mb-px transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                    active
                      ? "border-[#4A6B5D] text-[#4A6B5D] font-semibold"
                      : "border-transparent text-[#6B7280] hover:text-[#1F2937] font-medium"
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.id === "chat" && hasUnreadGroupChat && (
                    <span
                      aria-label="Unread group chat messages"
                      className="w-1.5 h-1.5 rounded-full bg-[#4A6B5D]"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      )}

      {/* Main Circle Sub-View */}
      {subView === "chat" && userId ? (
        <CircleFeed
          circle={activeCircle}
          members={members}
          currentUserId={userId}
          onBack={() => openSubView("home")}
          onSelectMember={(m) => router.push(`/members/${m.user_id}`)}
          onMessagesUpdated={handleMessagesUpdated}
        />
      ) : subView === "prayer" && userId ? (
        <CirclePrayerSection
          circle={activeCircle}
          members={members}
          currentUserId={userId}
          onSelectMember={(m) => router.push(`/members/${m.user_id}`)}
        />
      ) : subView === "docs" && userId ? (
        <CircleDocsView
          circle={activeCircle}
          members={members}
          currentUserId={userId}
          onBack={() => openSubView("home")}
        />
      ) : subView === "settings" ? (
        <CircleSettingsView
          circleId={activeCircle.id}
          initialUserId={userId ?? initialUserId}
          onBack={() => openSubView("home")}
          onCircleUpdated={loadCircleRoom}
        />
      ) : userId ? (
        <CircleHomeView
          circle={activeCircle}
          members={members}
          currentUserId={userId}
          sharedTodayIds={sharedTodayIds}
          ringHaloMap={ringHaloMap}
          hasUnreadGroupChat={hasUnreadGroupChat}
          onOpenChat={() => openSubView("chat")}
          onOpenPrayer={() => openSubView("prayer")}
          onOpenDocs={() => openSubView("docs")}
          onOpenSettings={() => openSubView("settings")}
        />
      ) : null}
    </div>
  );
}
