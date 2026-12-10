import { isPrayerExpired } from "@/lib/circle/prayer-timeline";

export const CIRCLE_UPDATES_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
export const CIRCLE_UPDATES_MAX_ITEMS = 12;

export interface RawCirclePrayer {
  id: string;
  user_id: string;
  content: string;
  is_answered: boolean;
  expires_at: string | null;
  created_at: string;
}

export interface RawCirclePrayerUpdate {
  prayer_id: string;
  user_id: string;
  kind: "update" | "answered";
  content: string;
  created_at: string;
}

export interface RawCircleVerseNote {
  id: string;
  user_id: string;
  book: string;
  chapter: number;
  verse_start: number;
  verse_end: number;
  content: string;
  created_at: string;
}

export interface RawCircleChatMessage {
  id: string;
  sender_id: string;
  parent_id: string | null;
  content: string | null;
  image_url: string | null;
  created_at: string;
}

export interface RawCircleDoc {
  id: string;
  title: string;
  updated_by: string | null;
  updated_at: string;
}

export type CircleUpdateItem =
  | {
      kind: "prayer";
      id: string;
      prayerId: string;
      authorId: string;
      authorName: string;
      content: string;
      isUpdate: boolean;
      isAnswered: boolean;
      praying: boolean;
      timestamp: string;
    }
  | {
      kind: "reflection";
      id: string;
      authorId: string;
      authorName: string;
      book: string;
      chapter: number;
      verseStart: number;
      verseEnd: number;
      content: string;
      timestamp: string;
    }
  | {
      kind: "chat";
      id: string;
      latestSenderName: string;
      otherParticipantCount: number;
      messageCount: number;
      snippet: string;
      timestamp: string;
    }
  | {
      kind: "doc";
      id: string;
      docId: string;
      authorName: string;
      title: string;
      timestamp: string;
    };

export interface BuildCircleUpdatesInput {
  currentUserId: string;
  memberNames: ReadonlyMap<string, string>;
  prayers: RawCirclePrayer[];
  prayerUpdates: RawCirclePrayerUpdate[];
  prayedIds: ReadonlySet<string>;
  verseNotes: RawCircleVerseNote[];
  chatMessages: RawCircleChatMessage[];
  docs: RawCircleDoc[];
  nowMs?: number;
  windowMs?: number;
  maxItems?: number;
  includeChat?: boolean;
}

function firstNameOf(
  memberNames: ReadonlyMap<string, string>,
  userId: string,
  currentUserId: string
): string {
  if (userId === currentUserId) return "You";
  const full = memberNames.get(userId) || "Circle Friend";
  return full.split(" ")[0] || "Circle Friend";
}

function formatMessageSnippet(
  content: string | null,
  hasImage: boolean
): string {
  const trimmed = (content ?? "").trim();
  if (!trimmed) return hasImage ? "Shared a photo" : "New message";
  if (trimmed.startsWith("[Prayer]")) {
    return trimmed.replace(/^\[Prayer\]\s*/i, "Prayer: ");
  }
  return trimmed;
}

function isWithinWindow(iso: string, cutoffMs: number): boolean {
  const ms = new Date(iso).getTime();
  return Number.isFinite(ms) && ms >= cutoffMs;
}

/**
 * Builds a calm, deduplicated, newest-first Circle Updates stream:
 * - Includes activity from all Circle members (including `currentUserId`, labeled "You").
 * - Restricted to the trailing 7-day window by default.
 * - Collapses all top-level Group Chat messages into 1 summary card.
 * - Keeps 1 card per updated Shared Doc (latest edit only).
 * - Deduplicates prayer updates onto their parent active prayer card.
 * - Capped at 12 items by default.
 */
export function buildCircleUpdates(
  input: BuildCircleUpdatesInput
): CircleUpdateItem[] {
  const nowMs = input.nowMs ?? Date.now();
  const windowMs = input.windowMs ?? CIRCLE_UPDATES_WINDOW_MS;
  const maxItems = input.maxItems ?? CIRCLE_UPDATES_MAX_ITEMS;
  const cutoffMs = nowMs - windowMs;
  const nowDate = new Date(nowMs);

  const items: CircleUpdateItem[] = [];

  // 1. Active prayers (new requests or recent updates)
  const latestUpdateByPrayer = new Map<string, RawCirclePrayerUpdate>();
  for (const upd of input.prayerUpdates) {
    if (!isWithinWindow(upd.created_at, cutoffMs)) continue;
    const prev = latestUpdateByPrayer.get(upd.prayer_id);
    if (
      !prev ||
      new Date(upd.created_at).getTime() > new Date(prev.created_at).getTime()
    ) {
      latestUpdateByPrayer.set(upd.prayer_id, upd);
    }
  }

  for (const prayer of input.prayers) {
    const recentUpdate = latestUpdateByPrayer.get(prayer.id);

    // Answered prayers surface for 7 days if they have a recent "answered" update
    if (prayer.is_answered) {
      if (recentUpdate && recentUpdate.kind === "answered") {
        items.push({
          kind: "prayer",
          id: `prayer-${prayer.id}`,
          prayerId: prayer.id,
          authorId: recentUpdate.user_id,
          authorName: firstNameOf(
            input.memberNames,
            recentUpdate.user_id,
            input.currentUserId
          ),
          content: recentUpdate.content || prayer.content,
          isUpdate: false,
          isAnswered: true,
          praying: input.prayedIds.has(prayer.id),
          timestamp: recentUpdate.created_at,
        });
      }
      continue;
    }

    if (isPrayerExpired(prayer.expires_at, prayer.is_answered, nowDate)) {
      continue;
    }

    const createdInWindow = isWithinWindow(prayer.created_at, cutoffMs);

    if (recentUpdate) {
      items.push({
        kind: "prayer",
        id: `prayer-${prayer.id}`,
        prayerId: prayer.id,
        authorId: recentUpdate.user_id,
        authorName: firstNameOf(
          input.memberNames,
          recentUpdate.user_id,
          input.currentUserId
        ),
        content: recentUpdate.content,
        isUpdate: true,
        isAnswered: false,
        praying: input.prayedIds.has(prayer.id),
        timestamp: recentUpdate.created_at,
      });
    } else if (createdInWindow) {
      items.push({
        kind: "prayer",
        id: `prayer-${prayer.id}`,
        prayerId: prayer.id,
        authorId: prayer.user_id,
        authorName: firstNameOf(
          input.memberNames,
          prayer.user_id,
          input.currentUserId
        ),
        content: prayer.content,
        isUpdate: false,
        isAnswered: false,
        praying: input.prayedIds.has(prayer.id),
        timestamp: prayer.created_at,
      });
    }
  }

  // 2. Verse reflections shared to this Circle
  for (const note of input.verseNotes) {
    if (!isWithinWindow(note.created_at, cutoffMs)) continue;
    items.push({
      kind: "reflection",
      id: `reflection-${note.id}`,
      authorId: note.user_id,
      authorName: firstNameOf(
        input.memberNames,
        note.user_id,
        input.currentUserId
      ),
      book: note.book,
      chapter: note.chapter,
      verseStart: note.verse_start,
      verseEnd: note.verse_end,
      content: note.content,
      timestamp: note.created_at,
    });
  }

  // 3. Top-level Group Chat messages — collapsed into 1 card (hidden once read)
  if (input.includeChat !== false) {
    const eligibleChat = input.chatMessages
      .filter(
        (m) => m.parent_id === null && isWithinWindow(m.created_at, cutoffMs)
      )
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );

    if (eligibleChat.length > 0) {
      const latest = eligibleChat[0];
      const distinctSenders = new Set(eligibleChat.map((m) => m.sender_id));
      items.push({
        kind: "chat",
        id: `chat-${latest.id}`,
        latestSenderName: firstNameOf(
          input.memberNames,
          latest.sender_id,
          input.currentUserId
        ),
        otherParticipantCount: Math.max(0, distinctSenders.size - 1),
        messageCount: eligibleChat.length,
        snippet: formatMessageSnippet(latest.content, Boolean(latest.image_url)),
        timestamp: latest.created_at,
      });
    }
  }

  // 4. Shared Docs updated within window (1 card per doc)
  const seenDocs = new Set<string>();
  for (const doc of input.docs) {
    if (seenDocs.has(doc.id)) continue;
    if (!doc.updated_by) continue;
    if (!isWithinWindow(doc.updated_at, cutoffMs)) continue;
    seenDocs.add(doc.id);
    items.push({
      kind: "doc",
      id: `doc-${doc.id}`,
      docId: doc.id,
      authorName: firstNameOf(
        input.memberNames,
        doc.updated_by,
        input.currentUserId
      ),
      title: doc.title || "Untitled Doc",
      timestamp: doc.updated_at,
    });
  }

  // Sort newest-first and cap
  items.sort(
    (a, b) =>
      new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  return items.slice(0, maxItems);
}
