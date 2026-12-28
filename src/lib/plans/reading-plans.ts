export interface BibleBook {
  name: string;
  chapters: number;
  testament: "OT" | "NT";
}

export interface ChapterRef {
  book: string;
  chapter: number;
}

export type PresetPlanId = "nt-90" | "gospels-psalms";

export function isPresetPlanId(value: unknown): value is PresetPlanId {
  return value === "nt-90" || value === "gospels-psalms";
}

export interface ReadingPlanPreset {
  id: PresetPlanId;
  title: string;
  subtitle: string;
  description: string;
  dailyTargetCount: number;
  sequence: ChapterRef[];
}

export const BIBLE_BOOKS: BibleBook[] = [
  // Old Testament (39)
  { name: "Genesis", chapters: 50, testament: "OT" },
  { name: "Exodus", chapters: 40, testament: "OT" },
  { name: "Leviticus", chapters: 27, testament: "OT" },
  { name: "Numbers", chapters: 36, testament: "OT" },
  { name: "Deuteronomy", chapters: 34, testament: "OT" },
  { name: "Joshua", chapters: 24, testament: "OT" },
  { name: "Judges", chapters: 21, testament: "OT" },
  { name: "Ruth", chapters: 4, testament: "OT" },
  { name: "1 Samuel", chapters: 31, testament: "OT" },
  { name: "2 Samuel", chapters: 24, testament: "OT" },
  { name: "1 Kings", chapters: 22, testament: "OT" },
  { name: "2 Kings", chapters: 25, testament: "OT" },
  { name: "1 Chronicles", chapters: 29, testament: "OT" },
  { name: "2 Chronicles", chapters: 36, testament: "OT" },
  { name: "Ezra", chapters: 10, testament: "OT" },
  { name: "Nehemiah", chapters: 13, testament: "OT" },
  { name: "Esther", chapters: 10, testament: "OT" },
  { name: "Job", chapters: 42, testament: "OT" },
  { name: "Psalms", chapters: 150, testament: "OT" },
  { name: "Proverbs", chapters: 31, testament: "OT" },
  { name: "Ecclesiastes", chapters: 12, testament: "OT" },
  { name: "Song of Solomon", chapters: 8, testament: "OT" },
  { name: "Isaiah", chapters: 66, testament: "OT" },
  { name: "Jeremiah", chapters: 52, testament: "OT" },
  { name: "Lamentations", chapters: 5, testament: "OT" },
  { name: "Ezekiel", chapters: 48, testament: "OT" },
  { name: "Daniel", chapters: 12, testament: "OT" },
  { name: "Hosea", chapters: 14, testament: "OT" },
  { name: "Joel", chapters: 3, testament: "OT" },
  { name: "Amos", chapters: 9, testament: "OT" },
  { name: "Obadiah", chapters: 1, testament: "OT" },
  { name: "Jonah", chapters: 4, testament: "OT" },
  { name: "Micah", chapters: 7, testament: "OT" },
  { name: "Nahum", chapters: 3, testament: "OT" },
  { name: "Habakkuk", chapters: 3, testament: "OT" },
  { name: "Zephaniah", chapters: 3, testament: "OT" },
  { name: "Haggai", chapters: 2, testament: "OT" },
  { name: "Zechariah", chapters: 14, testament: "OT" },
  { name: "Malachi", chapters: 4, testament: "OT" },
  // New Testament (27)
  { name: "Matthew", chapters: 28, testament: "NT" },
  { name: "Mark", chapters: 16, testament: "NT" },
  { name: "Luke", chapters: 24, testament: "NT" },
  { name: "John", chapters: 21, testament: "NT" },
  { name: "Acts", chapters: 28, testament: "NT" },
  { name: "Romans", chapters: 16, testament: "NT" },
  { name: "1 Corinthians", chapters: 16, testament: "NT" },
  { name: "2 Corinthians", chapters: 13, testament: "NT" },
  { name: "Galatians", chapters: 6, testament: "NT" },
  { name: "Ephesians", chapters: 6, testament: "NT" },
  { name: "Philippians", chapters: 4, testament: "NT" },
  { name: "Colossians", chapters: 4, testament: "NT" },
  { name: "1 Thessalonians", chapters: 5, testament: "NT" },
  { name: "2 Thessalonians", chapters: 3, testament: "NT" },
  { name: "1 Timothy", chapters: 6, testament: "NT" },
  { name: "2 Timothy", chapters: 4, testament: "NT" },
  { name: "Titus", chapters: 3, testament: "NT" },
  { name: "Philemon", chapters: 1, testament: "NT" },
  { name: "Hebrews", chapters: 13, testament: "NT" },
  { name: "James", chapters: 5, testament: "NT" },
  { name: "1 Peter", chapters: 5, testament: "NT" },
  { name: "2 Peter", chapters: 3, testament: "NT" },
  { name: "1 John", chapters: 5, testament: "NT" },
  { name: "2 John", chapters: 1, testament: "NT" },
  { name: "3 John", chapters: 1, testament: "NT" },
  { name: "Jude", chapters: 1, testament: "NT" },
  { name: "Revelation", chapters: 22, testament: "NT" },
];

function expandBooks(bookNames: string[]): ChapterRef[] {
  const result: ChapterRef[] = [];
  for (const name of bookNames) {
    const found = BIBLE_BOOKS.find((b) => b.name === name);
    if (!found) continue;
    for (let ch = 1; ch <= found.chapters; ch++) {
      result.push({ book: found.name, chapter: ch });
    }
  }
  return result;
}

function buildGospelsAndPsalmsSequence(): ChapterRef[] {
  const gospels = expandBooks(["Matthew", "Mark", "Luke", "John"]);
  const psalms = expandBooks(["Psalms"]);
  const sequence: ChapterRef[] = [];
  const maxLen = Math.max(gospels.length, psalms.length);
  for (let i = 0; i < maxLen; i++) {
    if (i < gospels.length) sequence.push(gospels[i]);
    if (i < psalms.length) sequence.push(psalms[i]);
  }
  return sequence;
}

const OT_BOOK_NAMES = BIBLE_BOOKS.filter((b) => b.testament === "OT").map(
  (b) => b.name
);

const NT_BOOK_NAMES = BIBLE_BOOKS.filter((b) => b.testament === "NT").map(
  (b) => b.name
);

const EPISTLE_BOOK_NAMES = [
  "Romans",
  "1 Corinthians",
  "2 Corinthians",
  "Galatians",
  "Ephesians",
  "Philippians",
  "Colossians",
  "1 Thessalonians",
  "2 Thessalonians",
  "1 Timothy",
  "2 Timothy",
  "Titus",
  "Philemon",
  "Hebrews",
  "James",
  "1 Peter",
  "2 Peter",
  "1 John",
  "2 John",
  "3 John",
  "Jude",
];

export interface BookGroupPreset {
  id: string;
  label: string;
  books: string[];
}

export const BOOK_GROUP_PRESETS: BookGroupPreset[] = [
  {
    id: "gospels",
    label: "Gospels",
    books: ["Matthew", "Mark", "Luke", "John"],
  },
  {
    id: "epistles",
    label: "Epistles",
    books: EPISTLE_BOOK_NAMES,
  },
  {
    id: "psalms-proverbs",
    label: "Psalms & Proverbs",
    books: ["Psalms", "Proverbs"],
  },
  {
    id: "whole-nt",
    label: "Whole NT",
    books: NT_BOOK_NAMES,
  },
  {
    id: "whole-ot",
    label: "Whole OT",
    books: OT_BOOK_NAMES,
  },
];

export const MIN_CHAPTERS_PER_DAY = 1;
export const MAX_CHAPTERS_PER_DAY = 50;

/** Clamps a user-entered daily pace to a valid integer in [1, 50]. */
export function clampChaptersPerDay(value: number): number {
  if (!Number.isFinite(value)) return MIN_CHAPTERS_PER_DAY;
  return Math.min(
    MAX_CHAPTERS_PER_DAY,
    Math.max(MIN_CHAPTERS_PER_DAY, Math.round(value))
  );
}

/** Formats a live summary such as "42 chapters · ~3 weeks at 2 ch/day". */
export function formatPlanDurationSummary(
  totalChapters: number,
  chaptersPerDay: number
): string {
  const chapters = Math.max(0, Math.round(totalChapters));
  if (chapters === 0) return "0 chapters";
  const pace = clampChaptersPerDay(chaptersPerDay);
  const days = Math.max(1, Math.ceil(chapters / pace));

  let duration: string;
  if (days < 14) {
    duration = `~${days} ${days === 1 ? "day" : "days"}`;
  } else if (days < 60) {
    const weeks = Math.max(1, Math.round(days / 7));
    duration = `~${weeks} ${weeks === 1 ? "week" : "weeks"}`;
  } else {
    const months = Math.max(1, Math.round(days / 30));
    duration = `~${months} ${months === 1 ? "month" : "months"}`;
  }

  return `${chapters} ${chapters === 1 ? "chapter" : "chapters"} · ${duration} at ${pace} ch/day`;
}

export const READING_PLAN_PRESETS: ReadingPlanPreset[] = [
  {
    id: "nt-90",
    title: "New Testament in 90 Days",
    subtitle: "3 chapters per portion • 260 chapters total",
    description:
      "Walk through the life of Jesus, the early Church, and the apostolic letters from Matthew to Revelation at an unhurried, grace-filled pace.",
    dailyTargetCount: 3,
    sequence: expandBooks(NT_BOOK_NAMES),
  },
  {
    id: "gospels-psalms",
    title: "Gospels + Psalms",
    subtitle: "1 Gospel chapter & 1 Psalm per portion • 239 chapters total",
    description:
      "Pair the words and ministry of Christ in the four Gospels alongside the prayers, laments, and praises of the Psalms.",
    dailyTargetCount: 2,
    sequence: buildGospelsAndPsalmsSequence(),
  },
];

export function chapterKey(book: string, chapter: number): string {
  return `${book}::${chapter}`;
}

export interface CustomScheduleSlot {
  timeOfDay: "Morning" | "Evening";
  track: string;
  chaptersPerDay: number;
}

export const WEEKDAYS = [
  { day: 0, short: "Sun", label: "Sunday" },
  { day: 1, short: "Mon", label: "Monday" },
  { day: 2, short: "Tue", label: "Tuesday" },
  { day: 3, short: "Wed", label: "Wednesday" },
  { day: 4, short: "Thu", label: "Thursday" },
  { day: 5, short: "Fri", label: "Friday" },
  { day: 6, short: "Sat", label: "Saturday" },
];

export function resolveTrackSequence(track: string): ChapterRef[] {
  if (track === "OT") {
    return expandBooks(
      BIBLE_BOOKS.filter((b) => b.testament === "OT").map((b) => b.name)
    );
  }
  if (track === "NT") {
    return expandBooks(NT_BOOK_NAMES);
  }
  if (track === "Gospels") {
    return expandBooks(["Matthew", "Mark", "Luke", "John"]);
  }
  if (track === "PsalmsProverbs") {
    return expandBooks(["Psalms", "Proverbs"]);
  }
  const parts = track
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return expandBooks(parts.length > 0 ? parts : [track]);
}

export interface SharedCustomPlanPayload {
  title: string;
  books: string[];
  chaptersPerDay: number;
  restDays: number[];
}

export type ParsedSharedPlan =
  | { kind: "preset"; preset: ReadingPlanPreset }
  | { kind: "custom"; custom: SharedCustomPlanPayload };

const CUSTOM_PLAN_PREFIX = "custom:";

export function encodeSharedCustomPlan(
  payload: SharedCustomPlanPayload
): string {
  return `${CUSTOM_PLAN_PREFIX}${JSON.stringify({
    title: payload.title.trim() || "Custom Plan",
    books: payload.books,
    chaptersPerDay: payload.chaptersPerDay,
    restDays: payload.restDays,
  })}`;
}

export function parseSharedPlan(
  sharedPlanId: string | null | undefined
): ParsedSharedPlan | null {
  if (!sharedPlanId) return null;
  const preset = READING_PLAN_PRESETS.find((p) => p.id === sharedPlanId);
  if (preset) return { kind: "preset", preset };

  if (sharedPlanId.startsWith(CUSTOM_PLAN_PREFIX)) {
    try {
      const parsed = JSON.parse(
        sharedPlanId.slice(CUSTOM_PLAN_PREFIX.length)
      ) as Partial<SharedCustomPlanPayload>;
      if (
        typeof parsed.title === "string" &&
        Array.isArray(parsed.books) &&
        parsed.books.length > 0
      ) {
        return {
          kind: "custom",
          custom: {
            title: parsed.title,
            books: parsed.books.filter((b): b is string => typeof b === "string"),
            chaptersPerDay:
              typeof parsed.chaptersPerDay === "number" &&
              parsed.chaptersPerDay >= 1
                ? parsed.chaptersPerDay
                : 1,
            restDays: Array.isArray(parsed.restDays)
              ? parsed.restDays.filter((d): d is number => typeof d === "number")
              : [],
          },
        };
      }
    } catch {
      return null;
    }
  }
  return null;
}

export function getSharedPlanTitle(
  sharedPlanId: string | null | undefined
): string | null {
  if (!sharedPlanId) return null;
  const parsed = parseSharedPlan(sharedPlanId);
  if (!parsed) return sharedPlanId;
  return parsed.kind === "preset" ? parsed.preset.title : parsed.custom.title;
}

export interface UnifiedPlan {
  id: string;
  title: string;
  presetId?: "nt-90" | "gospels-psalms" | null;
  books: string[];
  chaptersPerDay: number;
  restDays: number[];
  source: "personal" | "circle";
  circleId?: string;
  circleName?: string;
  startDate?: string | null;
}

export function resolveUnifiedPlanSequence(
  plan: Pick<UnifiedPlan, "presetId" | "books">
): ChapterRef[] {
  if (plan.presetId) {
    const preset = READING_PLAN_PRESETS.find((p) => p.id === plan.presetId);
    if (preset) return preset.sequence;
  }
  return expandBooks(plan.books);
}

/**
 * Expands and deduplicates all chapters across a custom schedule's slots
 * in slot order, preventing overlapping tracks from double-counting chapters.
 */
export function getScheduleSequence(
  slots: ReadonlyArray<Pick<CustomScheduleSlot, "track">>
): ChapterRef[] {
  const seen = new Set<string>();
  const seq: ChapterRef[] = [];
  for (const slot of slots) {
    for (const ch of resolveTrackSequence(slot.track)) {
      const k = chapterKey(ch.book, ch.chapter);
      if (!seen.has(k)) {
        seen.add(k);
        seq.push(ch);
      }
    }
  }
  return seq;
}

export function getNextUnreadChapters(
  sequence: ChapterRef[],
  completedKeys: { has(key: string): boolean },
  count = 1,
  sessionKeys?: { has(key: string): boolean }
): ChapterRef[] {
  const limit = Math.max(1, count);
  const remaining = sequence.filter((c) => {
    const key = chapterKey(c.book, c.chapter);
    return !completedKeys.has(key) || Boolean(sessionKeys?.has(key));
  });
  if (remaining.length > 0) return remaining.slice(0, limit);
  return sequence.length > 0 ? [sequence[0]] : [];
}

export interface ChapterPassageGroup {
  book: string;
  startChapter: number;
  endChapter: number;
  label: string;
  chapters: ChapterRef[];
}

/**
 * Groups contiguous chapters within the same book into clean display passages
 * (e.g. Matthew 1, 2, 3 -> "Matthew 1–3"; Matthew 3 + Psalms 3 -> two separate
 * passages "Matthew 3" and "Psalms 3" instead of a confusing cross-book dash).
 */
export function groupChapterPassages(
  chapters: ReadonlyArray<ChapterRef>
): ChapterPassageGroup[] {
  const groups: ChapterPassageGroup[] = [];

  for (const ch of chapters) {
    const prev = groups[groups.length - 1];
    if (prev && prev.book === ch.book && ch.chapter === prev.endChapter + 1) {
      prev.endChapter = ch.chapter;
      prev.chapters.push(ch);
      prev.label = `${prev.book} ${prev.startChapter}–${prev.endChapter}`;
    } else {
      groups.push({
        book: ch.book,
        startChapter: ch.chapter,
        endChapter: ch.chapter,
        label: `${ch.book} ${ch.chapter}`,
        chapters: [ch],
      });
    }
  }

  return groups;
}

export function isRestDay(
  restDays: number[],
  date: Date = new Date()
): boolean {
  return restDays.includes(date.getDay());
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Formats a Date into a local calendar key ("YYYY-MM-DD"). */
export function formatLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Parses and validates a "YYYY-MM-DD" calendar key. */
export function parseLocalDateKey(
  dateKey: string | null | undefined
): { year: number; month: number; day: number } | null {
  if (!dateKey) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

/** Formats a "YYYY-MM-DD" calendar key for calm display (e.g. "Mon, Jan 4"). */
export function formatShortCalendarDate(
  dateKey: string | null | undefined,
  referenceDate: Date = new Date()
): string {
  const parts = parseLocalDateKey(dateKey);
  if (!parts) return "";
  const localDate = new Date(parts.year, parts.month - 1, parts.day);
  const sameYear = parts.year === referenceDate.getFullYear();
  return localDate.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

export type ScheduledCircleReadingStatus =
  | "upcoming"
  | "reading"
  | "rest"
  | "completed";

export interface ScheduledCircleReading {
  status: ScheduledCircleReadingStatus;
  chapters: ChapterRef[];
  dayNumber: number;
  totalReadingDays: number;
  startDateKey: string;
}

/**
 * Computes today's shared calendar-synced reading for a Circle Plan.
 *
 * Unlike self-paced Personal Plans, Circle Plans advance strictly by calendar
 * days from `startDate` (skipping `restDays`) so every member sees the same
 * passage on the same day. Missed days are simply skipped without backlog, and
 * once the final scheduled day passes, the plan ends on schedule for everyone.
 */
export function getScheduledCircleReading(params: {
  sequence: ReadonlyArray<ChapterRef>;
  chaptersPerDay: number;
  restDays: ReadonlyArray<number>;
  startDate: string | null | undefined;
  today?: Date;
}): ScheduledCircleReading {
  const today = params.today ?? new Date();
  const todayKey = formatLocalDateKey(today);
  const todayParts = parseLocalDateKey(todayKey)!;
  const parsedStart = parseLocalDateKey(params.startDate);
  const startParts = parsedStart ?? todayParts;
  const startDateKey = parsedStart ? params.startDate!.trim() : todayKey;

  const pace = clampChaptersPerDay(params.chaptersPerDay);
  const totalReadingDays =
    params.sequence.length > 0 ? Math.ceil(params.sequence.length / pace) : 0;

  if (totalReadingDays === 0) {
    return {
      status: "completed",
      chapters: [],
      dayNumber: 0,
      totalReadingDays: 0,
      startDateKey,
    };
  }

  const startMs = Date.UTC(startParts.year, startParts.month - 1, startParts.day);
  const todayMs = Date.UTC(todayParts.year, todayParts.month - 1, todayParts.day);

  if (todayMs < startMs) {
    return {
      status: "upcoming",
      chapters: [],
      dayNumber: 0,
      totalReadingDays,
      startDateKey,
    };
  }

  const restSet = new Set<number>(
    params.restDays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
  );
  // Defensive guard: never allow all 7 weekdays to freeze a plan indefinitely
  const effectiveRestSet = restSet.size >= 7 ? new Set<number>() : restSet;

  const diffDays = Math.round((todayMs - startMs) / MS_PER_DAY);
  const readingDaysPerWeek = 7 - effectiveRestSet.size;
  const fullWeeks = Math.floor(diffDays / 7);
  const remDays = diffDays % 7;
  const startWeekday = new Date(startMs).getUTCDay();

  let priorReadingDays = fullWeeks * readingDaysPerWeek;
  for (let i = 0; i < remDays; i++) {
    const weekday = (startWeekday + i) % 7;
    if (!effectiveRestSet.has(weekday)) {
      priorReadingDays++;
    }
  }

  if (priorReadingDays >= totalReadingDays) {
    return {
      status: "completed",
      chapters: [],
      dayNumber: totalReadingDays,
      totalReadingDays,
      startDateKey,
    };
  }

  const todayWeekday = new Date(todayMs).getUTCDay();
  if (effectiveRestSet.has(todayWeekday)) {
    return {
      status: "rest",
      chapters: [],
      dayNumber: priorReadingDays,
      totalReadingDays,
      startDateKey,
    };
  }

  const startIdx = priorReadingDays * pace;
  return {
    status: "reading",
    chapters: params.sequence.slice(startIdx, startIdx + pace),
    dayNumber: priorReadingDays + 1,
    totalReadingDays,
    startDateKey,
  };
}

export type DailyReadingSource = "personal" | "circle" | "both";

export interface CombinedDailyReading {
  book: string;
  chapter: number;
  source: DailyReadingSource;
  circleName?: string;
  timeOfDay?: "Morning" | "Evening";
}

/**
 * Combines Personal and Circle daily readings into a single ordered list
 * without duplicate chapters, marking overlapping chapters as "both".
 */
export function combineDailyReadings(
  personalChapters: Array<ChapterRef & { timeOfDay?: "Morning" | "Evening" }>,
  circleChapters: ChapterRef[],
  circleName?: string
): CombinedDailyReading[] {
  const byKey = new Map<string, CombinedDailyReading>();
  const result: CombinedDailyReading[] = [];

  for (const ch of personalChapters) {
    const key = chapterKey(ch.book, ch.chapter);
    if (byKey.has(key)) continue;
    const item: CombinedDailyReading = {
      book: ch.book,
      chapter: ch.chapter,
      source: "personal",
      ...(ch.timeOfDay ? { timeOfDay: ch.timeOfDay } : {}),
    };
    byKey.set(key, item);
    result.push(item);
  }

  for (const ch of circleChapters) {
    const key = chapterKey(ch.book, ch.chapter);
    const existing = byKey.get(key);
    if (existing) {
      existing.source = "both";
      if (circleName) existing.circleName = circleName;
      continue;
    }
    const item: CombinedDailyReading = {
      book: ch.book,
      chapter: ch.chapter,
      source: "circle",
      ...(circleName ? { circleName } : {}),
    };
    byKey.set(key, item);
    result.push(item);
  }

  return result;
}
