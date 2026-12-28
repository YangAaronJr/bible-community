import { describe, expect, it } from "vitest";
import {
  BIBLE_BOOKS,
  BOOK_GROUP_PRESETS,
  chapterKey,
  clampChaptersPerDay,
  combineDailyReadings,
  encodeSharedCustomPlan,
  formatLocalDateKey,
  formatPlanDurationSummary,
  formatShortCalendarDate,
  getNextUnreadChapters,
  getScheduledCircleReading,
  getScheduleSequence,
  getSharedPlanTitle,
  groupChapterPassages,
  isPresetPlanId,
  isRestDay,
  parseLocalDateKey,
  parseSharedPlan,
  READING_PLAN_PRESETS,
  resolveTrackSequence,
  resolveUnifiedPlanSequence,
} from "./reading-plans";

describe("reading-plans", () => {
  it("contains all 66 canonical books (39 OT, 27 NT)", () => {
    expect(BIBLE_BOOKS).toHaveLength(66);
    expect(BIBLE_BOOKS.filter((b) => b.testament === "OT")).toHaveLength(39);
    expect(BIBLE_BOOKS.filter((b) => b.testament === "NT")).toHaveLength(27);
  });

  describe("READING_PLAN_PRESETS", () => {
    it("builds the nt-90 preset with 260 chapters in canonical order", () => {
      const nt90 = READING_PLAN_PRESETS.find((p) => p.id === "nt-90");
      expect(nt90).toBeDefined();
      expect(nt90!.dailyTargetCount).toBe(3);
      expect(nt90!.sequence).toHaveLength(260);
      expect(nt90!.sequence[0]).toEqual({ book: "Matthew", chapter: 1 });
      expect(nt90!.sequence[nt90!.sequence.length - 1]).toEqual({
        book: "Revelation",
        chapter: 22,
      });
    });

    it("builds the gospels-psalms preset interleaving Gospels (89) and Psalms (150)", () => {
      const gp = READING_PLAN_PRESETS.find((p) => p.id === "gospels-psalms");
      expect(gp).toBeDefined();
      expect(gp!.dailyTargetCount).toBe(2);
      expect(gp!.sequence).toHaveLength(239);
      expect(gp!.sequence.slice(0, 4)).toEqual([
        { book: "Matthew", chapter: 1 },
        { book: "Psalms", chapter: 1 },
        { book: "Matthew", chapter: 2 },
        { book: "Psalms", chapter: 2 },
      ]);
      expect(gp!.sequence[gp!.sequence.length - 1]).toEqual({
        book: "Psalms",
        chapter: 150,
      });
    });
  });

  describe("resolveTrackSequence", () => {
    it("expands OT, NT, Gospels, PsalmsProverbs, and single-book tracks", () => {
      const ot = resolveTrackSequence("OT");
      expect(ot).toHaveLength(929);
      expect(ot[0]).toEqual({ book: "Genesis", chapter: 1 });
      expect(ot[ot.length - 1]).toEqual({ book: "Malachi", chapter: 4 });

      const nt = resolveTrackSequence("NT");
      expect(nt).toHaveLength(260);

      const gospels = resolveTrackSequence("Gospels");
      expect(gospels).toHaveLength(89);
      expect(gospels[0]).toEqual({ book: "Matthew", chapter: 1 });
      expect(gospels[gospels.length - 1]).toEqual({ book: "John", chapter: 21 });

      const psalmsProverbs = resolveTrackSequence("PsalmsProverbs");
      expect(psalmsProverbs).toHaveLength(181);
      expect(psalmsProverbs[0]).toEqual({ book: "Psalms", chapter: 1 });
      expect(psalmsProverbs[psalmsProverbs.length - 1]).toEqual({
        book: "Proverbs",
        chapter: 31,
      });

      const romans = resolveTrackSequence("Romans");
      expect(romans).toHaveLength(16);
      expect(romans[15]).toEqual({ book: "Romans", chapter: 16 });

      expect(resolveTrackSequence("NonExistentBook")).toEqual([]);

      const multi = resolveTrackSequence("Romans, Galatians, Ephesians");
      expect(multi).toHaveLength(16 + 6 + 6);
      expect(multi[0]).toEqual({ book: "Romans", chapter: 1 });
      expect(multi[multi.length - 1]).toEqual({ book: "Ephesians", chapter: 6 });
    });
  });

  describe("shared custom plan encoding & parsing", () => {
    it("encodes and parses a shared custom plan and resolves its title", () => {
      const encoded = encodeSharedCustomPlan({
        title: "Epistles Study",
        books: ["Romans", "Galatians"],
        chaptersPerDay: 2,
        restDays: [0],
      });
      const parsed = parseSharedPlan(encoded);
      expect(parsed).toEqual({
        kind: "custom",
        custom: {
          title: "Epistles Study",
          books: ["Romans", "Galatians"],
          chaptersPerDay: 2,
          restDays: [0],
        },
      });
      expect(getSharedPlanTitle(encoded)).toBe("Epistles Study");
      expect(getSharedPlanTitle("nt-90")).toBe("New Testament in 90 Days");
      expect(parseSharedPlan(null)).toBeNull();
    });
  });

  describe("chapterKey", () => {
    it("formats canonical book::chapter keys", () => {
      expect(chapterKey("Psalms", 23)).toBe("Psalms::23");
      expect(chapterKey("1 John", 4)).toBe("1 John::4");
    });
  });

  describe("unified plan & Journey helpers", () => {
    it("resolves unified plan sequences and next unread chapters", () => {
      const seq = resolveUnifiedPlanSequence({
        presetId: null,
        books: ["Jude", "Philemon"],
      });
      expect(seq).toEqual([
        { book: "Jude", chapter: 1 },
        { book: "Philemon", chapter: 1 },
      ]);

      const completed = new Set(["Jude::1"]);
      expect(getNextUnreadChapters(seq, completed, 1)).toEqual([
        { book: "Philemon", chapter: 1 },
      ]);
      expect(
        getNextUnreadChapters(seq, new Set(["Jude::1", "Philemon::1"]), 1)
      ).toEqual([{ book: "Jude", chapter: 1 }]);
    });

    it("deduplicates overlapping tracks in getScheduleSequence", () => {
      const seq = getScheduleSequence([
        { track: "Jude, Philemon" },
        { track: "Philemon, 3 John" },
      ]);
      expect(seq).toEqual([
        { book: "Jude", chapter: 1 },
        { book: "Philemon", chapter: 1 },
        { book: "3 John", chapter: 1 },
      ]);
    });

    it("checks Sabbath rest days", () => {
      const sunday = new Date("2026-11-15T12:00:00Z"); // Sunday = 0
      expect(isRestDay([0], sunday)).toBe(true);
      expect(isRestDay([3], sunday)).toBe(false);
    });

    it("combines personal and circle daily readings without duplicates", () => {
      const combined = combineDailyReadings(
        [
          { book: "John", chapter: 1 },
          { book: "Psalms", chapter: 23, timeOfDay: "Morning" },
        ],
        [
          { book: "Psalms", chapter: 23 },
          { book: "Romans", chapter: 8 },
        ],
        "Oak Fellowship"
      );

      expect(combined).toEqual([
        { book: "John", chapter: 1, source: "personal" },
        {
          book: "Psalms",
          chapter: 23,
          source: "both",
          circleName: "Oak Fellowship",
          timeOfDay: "Morning",
        },
        {
          book: "Romans",
          chapter: 8,
          source: "circle",
          circleName: "Oak Fellowship",
        },
      ]);
    });

    it("validates preset plan IDs", () => {
      expect(isPresetPlanId("nt-90")).toBe(true);
      expect(isPresetPlanId("gospels-psalms")).toBe(true);
      expect(isPresetPlanId("custom-123")).toBe(false);
      expect(isPresetPlanId(null)).toBe(false);
    });

    it("provides quick-select book groups with valid canonical book names", () => {
      const bookNames = new Set(BIBLE_BOOKS.map((b) => b.name));
      expect(BOOK_GROUP_PRESETS.map((g) => g.label)).toEqual([
        "Gospels",
        "Epistles",
        "Psalms & Proverbs",
        "Whole NT",
        "Whole OT",
      ]);
      for (const group of BOOK_GROUP_PRESETS) {
        expect(group.books.length).toBeGreaterThan(0);
        for (const name of group.books) {
          expect(bookNames.has(name)).toBe(true);
        }
      }
      expect(
        BOOK_GROUP_PRESETS.find((g) => g.id === "whole-nt")?.books
      ).toHaveLength(27);
      expect(
        BOOK_GROUP_PRESETS.find((g) => g.id === "whole-ot")?.books
      ).toHaveLength(39);
    });

    it("clamps daily pace between 1 and 50", () => {
      expect(clampChaptersPerDay(0)).toBe(1);
      expect(clampChaptersPerDay(-5)).toBe(1);
      expect(clampChaptersPerDay(Number.NaN)).toBe(1);
      expect(clampChaptersPerDay(2)).toBe(2);
      expect(clampChaptersPerDay(4.4)).toBe(4);
      expect(clampChaptersPerDay(99)).toBe(50);
    });

    it("formats live plan duration summaries", () => {
      expect(formatPlanDurationSummary(0, 2)).toBe("0 chapters");
      expect(formatPlanDurationSummary(1, 2)).toBe("1 chapter · ~1 day at 2 ch/day");
      expect(formatPlanDurationSummary(42, 2)).toBe(
        "42 chapters · ~3 weeks at 2 ch/day"
      );
      expect(formatPlanDurationSummary(260, 4)).toBe(
        "260 chapters · ~2 months at 4 ch/day"
      );
    });
  });

  describe("calendar-synced Circle Plan scheduling", () => {
    const philippians = resolveTrackSequence("Philippians"); // 4 chapters

    it("formats and parses local YYYY-MM-DD calendar keys", () => {
      expect(formatLocalDateKey(new Date(2026, 11, 28))).toBe("2026-12-28");
      expect(parseLocalDateKey("2026-12-28")).toEqual({
        year: 2026,
        month: 12,
        day: 28,
      });
      expect(parseLocalDateKey("2026-02-30")).toBeNull();
      expect(parseLocalDateKey("not-a-date")).toBeNull();
      expect(parseLocalDateKey(null)).toBeNull();
    });

    it("formats short calendar dates cleanly", () => {
      const ref = new Date(2026, 11, 28);
      expect(formatShortCalendarDate("2026-12-28", ref)).toBe("Mon, Dec 28");
      expect(formatShortCalendarDate("2027-01-04", ref)).toBe(
        "Mon, Jan 4, 2027"
      );
      expect(formatShortCalendarDate(null, ref)).toBe("");
    });

    it("returns upcoming before the Circle start date", () => {
      const res = getScheduledCircleReading({
        sequence: philippians,
        chaptersPerDay: 1,
        restDays: [],
        startDate: "2026-12-28",
        today: new Date(2026, 11, 27),
      });
      expect(res).toEqual({
        status: "upcoming",
        chapters: [],
        dayNumber: 0,
        totalReadingDays: 4,
        startDateKey: "2026-12-28",
      });
    });

    it("advances strictly by calendar day so missed days are skipped", () => {
      const day1 = getScheduledCircleReading({
        sequence: philippians,
        chaptersPerDay: 1,
        restDays: [],
        startDate: "2026-12-28",
        today: new Date(2026, 11, 28),
      });
      expect(day1.status).toBe("reading");
      expect(day1.dayNumber).toBe(1);
      expect(day1.chapters).toEqual([{ book: "Philippians", chapter: 1 }]);

      // Even if member missed Dec 28 and Dec 29, on Dec 30 they see Chapter 3
      const day3 = getScheduledCircleReading({
        sequence: philippians,
        chaptersPerDay: 1,
        restDays: [],
        startDate: "2026-12-28",
        today: new Date(2026, 11, 30),
      });
      expect(day3.status).toBe("reading");
      expect(day3.dayNumber).toBe(3);
      expect(day3.chapters).toEqual([{ book: "Philippians", chapter: 3 }]);

      // Past the final scheduled day (Dec 31 = Ch 4), Jan 1 ends on schedule
      const afterEnd = getScheduledCircleReading({
        sequence: philippians,
        chaptersPerDay: 1,
        restDays: [],
        startDate: "2026-12-28",
        today: new Date(2027, 0, 1),
      });
      expect(afterEnd.status).toBe("completed");
      expect(afterEnd.chapters).toEqual([]);
    });

    it("honors Sabbath rest days without skipping chapters and ends on schedule even on a rest day", () => {
      // Start Fri Dec 25, Sunday (0) is rest day:
      // Fri 25 = Ch 1, Sat 26 = Ch 2, Sun 27 = rest, Mon 28 = Ch 3, Tue 29 = Ch 4, Wed 30+ = completed
      const sunRest = getScheduledCircleReading({
        sequence: philippians,
        chaptersPerDay: 1,
        restDays: [0],
        startDate: "2026-12-25",
        today: new Date(2026, 11, 27), // Sunday
      });
      expect(sunRest.status).toBe("rest");
      expect(sunRest.chapters).toEqual([]);

      const monResume = getScheduledCircleReading({
        sequence: philippians,
        chaptersPerDay: 1,
        restDays: [0],
        startDate: "2026-12-25",
        today: new Date(2026, 11, 28), // Monday
      });
      expect(monResume.status).toBe("reading");
      expect(monResume.dayNumber).toBe(3);
      expect(monResume.chapters).toEqual([{ book: "Philippians", chapter: 3 }]);

      // Next Sunday (Jan 3) is after plan ended — must report completed, not rest
      const nextSunday = getScheduledCircleReading({
        sequence: philippians,
        chaptersPerDay: 1,
        restDays: [0],
        startDate: "2026-12-25",
        today: new Date(2027, 0, 3), // Sunday
      });
      expect(nextSunday.status).toBe("completed");
      expect(nextSunday.chapters).toEqual([]);
    });

    it("supports multi-chapter pace, partial final day, and multi-week spans", () => {
      const fiveChapters = resolveTrackSequence("1 John"); // 5 chapters
      // 2 ch/day => Day 1: 1-2, Day 2: 3-4, Day 3: 5 (partial)
      const day3 = getScheduledCircleReading({
        sequence: fiveChapters,
        chaptersPerDay: 2,
        restDays: [],
        startDate: "2026-12-01",
        today: new Date(2026, 11, 3),
      });
      expect(day3.status).toBe("reading");
      expect(day3.totalReadingDays).toBe(3);
      expect(day3.chapters).toEqual([{ book: "1 John", chapter: 5 }]);

      // Multi-week span across 2 full weeks + 1 day with Sundays off (15 calendar days, 2 Sundays => 13 prior reading days => Day 14)
      const romans = resolveTrackSequence("Romans"); // 16 chapters
      const week3Day = getScheduledCircleReading({
        sequence: romans,
        chaptersPerDay: 1,
        restDays: [0],
        startDate: "2026-12-01", // Tue
        today: new Date(2026, 11, 16), // Wed (+15 days: Sun Dec 6 & Sun Dec 13 skipped => 13 prior reading days)
      });
      expect(week3Day.status).toBe("reading");
      expect(week3Day.dayNumber).toBe(14);
      expect(week3Day.chapters).toEqual([{ book: "Romans", chapter: 14 }]);
    });

    it("groups contiguous same-book chapters and keeps different books separate", () => {
      expect(
        groupChapterPassages([
          { book: "Matthew", chapter: 3 },
          { book: "Psalms", chapter: 3 },
        ]).map((g) => g.label)
      ).toEqual(["Matthew 3", "Psalms 3"]);

      expect(
        groupChapterPassages([
          { book: "Matthew", chapter: 28 },
          { book: "Mark", chapter: 1 },
          { book: "Mark", chapter: 2 },
        ]).map((g) => g.label)
      ).toEqual(["Matthew 28", "Mark 1–2"]);

      expect(
        groupChapterPassages([
          { book: "Philippians", chapter: 1 },
          { book: "Philippians", chapter: 2 },
          { book: "Philippians", chapter: 3 },
        ]).map((g) => g.label)
      ).toEqual(["Philippians 1–3"]);
    });

    it("falls back to today when startDate is missing and guards against all-7-days rest", () => {
      const fallback = getScheduledCircleReading({
        sequence: philippians,
        chaptersPerDay: 1,
        restDays: [0, 1, 2, 3, 4, 5, 6],
        startDate: null,
        today: new Date(2026, 11, 28),
      });
      expect(fallback.status).toBe("reading");
      expect(fallback.dayNumber).toBe(1);
      expect(fallback.startDateKey).toBe("2026-12-28");
      expect(fallback.chapters).toEqual([{ book: "Philippians", chapter: 1 }]);
    });
  });
});
