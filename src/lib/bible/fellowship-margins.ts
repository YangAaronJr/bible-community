import {
  safeGetStorageItem,
  safeSetStorageItem,
} from "@/lib/storage/safe-storage";

export const FELLOWSHIP_MARGINS_STORAGE_KEY = "selah_show_fellowship_margins";

export type ReflectionVisibilityLike =
  | "private"
  | "friends"
  | "circles"
  | "friends_and_circles";

export interface FellowshipNoteLike {
  id: string;
  user_id: string;
  author_name: string;
  author_avatar_url?: string | null;
  circle_id: string | null;
  verse_start: number;
  verse_end: number;
  visibility: ReflectionVisibilityLike;
  target_circle_ids: string[];
  created_at: string;
}

export type FellowshipFilter =
  | { kind: "all" }
  | { kind: "friends" }
  | { kind: "circle"; circleId: string };

export interface AuthorChip {
  userId: string;
  name: string;
  avatarUrl: string | null;
}

/**
 * True when a note belongs to another reader and is shared (non-private).
 */
export function isFellowshipNote(
  note: Pick<FellowshipNoteLike, "user_id" | "visibility">,
  currentUserId: string | null
): boolean {
  if (note.visibility === "private") return false;
  if (!currentUserId) return true;
  return note.user_id !== currentUserId;
}

/**
 * Split chapter notes into the current user's own notes vs. shared fellowship notes from others.
 */
export function partitionChapterNotes<T extends FellowshipNoteLike>(
  notes: T[],
  currentUserId: string | null
): { ownNotes: T[]; fellowshipNotes: T[] } {
  const ownNotes: T[] = [];
  const fellowshipNotes: T[] = [];

  for (const note of notes) {
    if (currentUserId && note.user_id === currentUserId) {
      ownNotes.push(note);
    } else if (isFellowshipNote(note, currentUserId)) {
      fellowshipNotes.push(note);
    }
  }

  return { ownNotes, fellowshipNotes };
}

/**
 * Whether a fellowship note matches the active source filter (All / Friends / specific Circle).
 */
export function matchesFellowshipFilter(
  note: Pick<FellowshipNoteLike, "visibility" | "circle_id" | "target_circle_ids">,
  filter: FellowshipFilter
): boolean {
  if (filter.kind === "all") return true;

  if (filter.kind === "friends") {
    return (
      note.visibility === "friends" ||
      note.visibility === "friends_and_circles"
    );
  }

  if (
    note.visibility !== "circles" &&
    note.visibility !== "friends_and_circles"
  ) {
    return false;
  }

  return (
    note.target_circle_ids.includes(filter.circleId) ||
    note.circle_id === filter.circleId
  );
}

/**
 * Filter fellowship notes and sort them in canonical reading order (verse_start, verse_end, created_at).
 */
export function filterFellowshipNotes<T extends FellowshipNoteLike>(
  fellowshipNotes: T[],
  filter: FellowshipFilter
): T[] {
  return fellowshipNotes
    .filter((note) => matchesFellowshipFilter(note, filter))
    .sort((a, b) => {
      if (a.verse_start !== b.verse_start) return a.verse_start - b.verse_start;
      if (a.verse_end !== b.verse_end) return a.verse_end - b.verse_end;
      return a.created_at.localeCompare(b.created_at);
    });
}

/**
 * Extract up to `max` unique authors (deduplicated by user_id) for overlapping avatar stacks.
 */
export function getUniqueAuthors(
  notes: Pick<FellowshipNoteLike, "user_id" | "author_name" | "author_avatar_url">[],
  max = 3
): { authors: AuthorChip[]; overflowCount: number } {
  const seen = new Set<string>();
  const all: AuthorChip[] = [];

  for (const note of notes) {
    if (seen.has(note.user_id)) continue;
    seen.add(note.user_id);
    all.push({
      userId: note.user_id,
      name: note.author_name || "Fellow Reader",
      avatarUrl: note.author_avatar_url ?? null,
    });
  }

  return {
    authors: all.slice(0, max),
    overflowCount: Math.max(0, all.length - max),
  };
}

/**
 * Human-readable source label for a fellowship note (e.g. "Friends", "Morning Grace", "Friends · Morning Grace").
 */
export function formatFellowshipSourceLabel(
  note: Pick<FellowshipNoteLike, "visibility" | "circle_id" | "target_circle_ids">,
  circleNameById: Map<string, string>
): string {
  if (note.visibility === "private") return "Only Me";
  if (note.visibility === "friends") return "Friends";

  const matchedNames = (note.target_circle_ids || [])
    .map((id) => circleNameById.get(id))
    .filter((name): name is string => Boolean(name));

  const circleLabel =
    matchedNames.length > 0
      ? matchedNames.join(", ")
      : note.circle_id && circleNameById.has(note.circle_id)
        ? circleNameById.get(note.circle_id)!
        : "Circle";

  if (note.visibility === "friends_and_circles") {
    return `Friends · ${circleLabel}`;
  }
  return circleLabel;
}

/**
 * Concise verse range label for margin cards and pills.
 */
export function formatVerseRangeShort(start: number, end: number): string {
  return end > start ? `vv. ${start}–${end}` : `v. ${start}`;
}

/**
 * Read persisted preference for showing fellowship margins (defaults to true).
 */
export function readShowFellowshipMarginsPref(): boolean {
  const raw = safeGetStorageItem(FELLOWSHIP_MARGINS_STORAGE_KEY);
  if (raw === "false") return false;
  return true;
}

/**
 * Persist preference for showing fellowship margins.
 */
export function writeShowFellowshipMarginsPref(show: boolean): void {
  safeSetStorageItem(FELLOWSHIP_MARGINS_STORAGE_KEY, show ? "true" : "false");
}
