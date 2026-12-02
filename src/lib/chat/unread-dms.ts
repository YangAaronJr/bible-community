import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";

export interface LatestIncomingDm {
  friendshipId: string;
  senderId: string;
  createdAt: string;
}

/**
 * Returns the latest read timestamp in milliseconds between DB and localStorage.
 */
export function getLatestReadMs(
  dbIso: string | null | undefined,
  localIso: string | null | undefined
): number {
  const dbMs = dbIso ? new Date(dbIso).getTime() : 0;
  const localMs = localIso ? new Date(localIso).getTime() : 0;
  return Math.max(
    Number.isFinite(dbMs) ? dbMs : 0,
    Number.isFinite(localMs) ? localMs : 0
  );
}

function getLocalDmLastRead(friendshipId: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(`dm_last_read_${friendshipId}`);
  } catch {
    return null;
  }
}

/**
 * Determines whether a friendship has an unread incoming DM by comparing its
 * latest incoming message timestamp against DB and localStorage read markers.
 */
export function isDmUnread(
  friendshipId: string,
  latestIncomingAt: string | null | undefined,
  dbLastReadAt: string | null | undefined
): boolean {
  if (!latestIncomingAt) return false;
  const latestMs = new Date(latestIncomingAt).getTime();
  if (!Number.isFinite(latestMs)) return false;
  const lastReadMs = getLatestReadMs(
    dbLastReadAt,
    getLocalDmLastRead(friendshipId)
  );
  return lastReadMs === 0 || latestMs > lastReadMs;
}

/**
 * Fetches DB `user_read_states` for a list of DM friendship IDs in one query.
 */
export async function fetchDmReadStates(
  supabase: SupabaseClient<Database>,
  userId: string,
  friendshipIds: string[]
): Promise<Map<string, string>> {
  const readMap = new Map<string, string>();
  if (friendshipIds.length === 0) return readMap;

  const { data } = await supabase
    .from("user_read_states")
    .select("scope_id, last_read_at")
    .eq("user_id", userId)
    .eq("scope_type", "dm")
    .in("scope_id", friendshipIds);

  for (const row of data || []) {
    readMap.set(row.scope_id, row.last_read_at);
  }
  return readMap;
}

/**
 * Fetches the latest incoming DM per friendship in a single batched query
 * instead of issuing one query per friendship (N+1).
 */
export async function fetchLatestIncomingDms(
  supabase: SupabaseClient<Database>,
  userId: string,
  friendshipIds: string[]
): Promise<Map<string, LatestIncomingDm>> {
  const result = new Map<string, LatestIncomingDm>();
  if (friendshipIds.length === 0) return result;

  const limit = Math.min(Math.max(friendshipIds.length * 10, 50), 500);
  const { data } = await supabase
    .from("messages")
    .select("friendship_id, sender_id, created_at")
    .in("friendship_id", friendshipIds)
    .neq("sender_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);

  for (const row of data || []) {
    if (!row.friendship_id || result.has(row.friendship_id)) continue;
    result.set(row.friendship_id, {
      friendshipId: row.friendship_id,
      senderId: row.sender_id,
      createdAt: row.created_at,
    });
    if (result.size === friendshipIds.length) break;
  }

  return result;
}
