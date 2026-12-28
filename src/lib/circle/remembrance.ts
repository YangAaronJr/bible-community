import {
  clampChaptersPerDay,
  getScheduledCircleReading,
  type ChapterRef,
} from "@/lib/plans/reading-plans";

export type RemembranceStoneKind = "answered" | "praise" | "milestone";

export type StoneToneVariant =
  | "sage-1"
  | "sage-2"
  | "sage-3"
  | "gold-1"
  | "gold-2"
  | "clay-1"
  | "plum-1"
  | "plum-2";

export interface CompletedCircleBookMilestone {
  book: string;
  chapterCount: number;
  milestoneKey: string;
}

export interface RawPrayerTimelineUpdate {
  id: string;
  kind: "update" | "answered";
  content: string;
  created_at: string;
}

export interface PrayerTimelineEntry {
  id: string;
  kind: "update" | "answered";
  content: string;
  dateLabel: string;
}

export interface RawAnsweredPrayerStone {
  id: string;
  user_id: string;
  content: string;
  praiseNote: string | null;
  created_at: string;
  answeredAt: string;
  updates?: ReadonlyArray<RawPrayerTimelineUpdate>;
}

export interface RawPersistedStone {
  id: string;
  created_by: string;
  kind: "praise" | "milestone";
  title: string;
  body: string;
  milestone_key: string | null;
  created_at: string;
}

export interface RemembranceStoneItem {
  id: string;
  persistedId: string | null;
  kind: RemembranceStoneKind;
  shortLabel: string;
  title: string;
  body: string;
  originalRequest: string | null;
  originalDateLabel: string | null;
  timeline: PrayerTimelineEntry[];
  authorName: string;
  canDelete: boolean;
  createdAt: string;
  dateLabel: string;
  fullDateLabel: string;
  tone: StoneToneVariant;
  spanClass: string;
}

/**
 * Determines which books in a Circle's calendar-synced reading plan have had
 * all of their scheduled chapters pass as of `today`.
 */
export function getCompletedCirclePlanBooks(params: {
  sequence: ReadonlyArray<ChapterRef>;
  chaptersPerDay: number;
  restDays: ReadonlyArray<number>;
  startDate: string | null | undefined;
  today?: Date;
}): CompletedCircleBookMilestone[] {
  if (params.sequence.length === 0) return [];

  const schedule = getScheduledCircleReading(params);
  if (schedule.status === "upcoming") return [];

  const pace = clampChaptersPerDay(params.chaptersPerDay);
  const completedChapterLimit =
    schedule.status === "completed"
      ? params.sequence.length
      : schedule.status === "reading"
        ? Math.max(0, (schedule.dayNumber - 1) * pace)
        : Math.max(0, schedule.dayNumber * pace);

  if (completedChapterLimit <= 0) return [];

  const lastIndexByBook = new Map<string, number>();
  const countByBook = new Map<string, number>();
  const bookOrder: string[] = [];

  for (let i = 0; i < params.sequence.length; i++) {
    const { book } = params.sequence[i];
    if (!lastIndexByBook.has(book)) {
      bookOrder.push(book);
    }
    lastIndexByBook.set(book, i);
    countByBook.set(book, (countByBook.get(book) ?? 0) + 1);
  }

  const completed: CompletedCircleBookMilestone[] = [];
  for (const book of bookOrder) {
    const lastIdx = lastIndexByBook.get(book) ?? 0;
    if (lastIdx < completedChapterLimit) {
      completed.push({
        book,
        chapterCount: countByBook.get(book) ?? 1,
        milestoneKey: `${schedule.startDateKey}::${book}`,
      });
    }
  }

  return completed;
}

/**
 * Produces a concise 1–3 word serif whisper for the Whisper Tiles mosaic.
 */
export function deriveShortWhisperLabel(text: string, maxChars = 24): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return "Faithfulness";
  if (cleaned.length <= maxChars) return cleaned;

  const words = cleaned.split(" ");
  let acc = "";
  for (const word of words) {
    const next = acc ? `${acc} ${word}` : word;
    if (next.length > maxChars) break;
    acc = next;
  }
  return acc || cleaned.slice(0, maxChars).trim();
}

const SPAN_PATTERN = [
  "col-span-2 row-span-2",
  "col-span-1 row-span-1",
  "col-span-1 row-span-1",
  "col-span-1 row-span-2",
  "col-span-2 row-span-1",
  "col-span-1 row-span-1",
  "col-span-1 row-span-1",
  "col-span-2 row-span-1",
  "col-span-1 row-span-1",
];

function pickTone(kind: RemembranceStoneKind, index: number): StoneToneVariant {
  if (kind === "answered") {
    const tones: StoneToneVariant[] = ["sage-1", "sage-2", "sage-3"];
    return tones[index % tones.length];
  }
  if (kind === "praise") {
    const tones: StoneToneVariant[] = ["gold-1", "clay-1", "gold-2"];
    return tones[index % tones.length];
  }
  const tones: StoneToneVariant[] = ["plum-1", "plum-2"];
  return tones[index % tones.length];
}

function formatStoneDates(iso: string): { short: string; full: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return { short: "", full: "" };
  }
  return {
    short: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    full: d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }),
  };
}

/**
 * Builds the sorted, tinted Whisper Tiles mosaic combining answered prayers,
 * standalone praises/testimonies, and finished-book milestones.
 */
export function buildRemembranceMosaic(params: {
  answeredPrayers: ReadonlyArray<RawAnsweredPrayerStone>;
  persistedStones: ReadonlyArray<RawPersistedStone>;
  memberNames: ReadonlyMap<string, string>;
  circleName: string;
  currentUserId: string;
}): RemembranceStoneItem[] {
  const rawItems: Array<
    Omit<RemembranceStoneItem, "tone" | "spanClass"> & { sortMs: number }
  > = [];

  for (const p of params.answeredPrayers) {
    const author =
      params.memberNames.get(p.user_id)?.split(" ")[0] || "A friend";
    const dates = formatStoneDates(p.answeredAt);
    const origDates = formatStoneDates(p.created_at);
    const timeline: PrayerTimelineEntry[] = (p.updates ?? []).map((u) => ({
      id: u.id,
      kind: u.kind,
      content: u.content.trim(),
      dateLabel: formatStoneDates(u.created_at).full,
    }));
    const title = p.praiseNote?.trim()
      ? deriveShortWhisperLabel(p.praiseNote, 48)
      : deriveShortWhisperLabel(p.content, 48);
    rawItems.push({
      id: `answered-${p.id}`,
      persistedId: null,
      kind: "answered",
      shortLabel: deriveShortWhisperLabel(p.praiseNote || p.content, 22),
      title,
      body: p.praiseNote?.trim() || p.content.trim(),
      originalRequest: p.content.trim(),
      originalDateLabel: origDates.full,
      timeline,
      authorName: author,
      canDelete: false,
      createdAt: p.answeredAt,
      dateLabel: dates.short,
      fullDateLabel: dates.full,
      sortMs: new Date(p.answeredAt).getTime() || 0,
    });
  }

  for (const s of params.persistedStones) {
    const isMilestone = s.kind === "milestone";
    const author = isMilestone
      ? params.circleName
      : params.memberNames.get(s.created_by)?.split(" ")[0] || "A friend";
    const dates = formatStoneDates(s.created_at);
    rawItems.push({
      id: `stone-${s.id}`,
      persistedId: s.id,
      kind: s.kind,
      shortLabel: deriveShortWhisperLabel(s.title, 22),
      title: s.title,
      body: s.body,
      originalRequest: null,
      originalDateLabel: null,
      timeline: [],
      authorName: author,
      canDelete: !isMilestone && s.created_by === params.currentUserId,
      createdAt: s.created_at,
      dateLabel: dates.short,
      fullDateLabel: dates.full,
      sortMs: new Date(s.created_at).getTime() || 0,
    });
  }

  rawItems.sort((a, b) => b.sortMs - a.sortMs);

  const kindCounters: Record<RemembranceStoneKind, number> = {
    answered: 0,
    praise: 0,
    milestone: 0,
  };

  return rawItems.map((item, idx) => {
    const kIdx = kindCounters[item.kind]++;
    const { sortMs: _omit, ...rest } = item;
    void _omit;
    return {
      ...rest,
      tone: pickTone(item.kind, kIdx),
      spanClass: SPAN_PATTERN[idx % SPAN_PATTERN.length],
    };
  });
}
