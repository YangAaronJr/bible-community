import { describe, expect, it } from "vitest";
import {
  buildKeepFinishedChapterRows,
  buildSeededChapterRows,
  computePlanProgress,
  countOverlappingFinishedChapters,
  groupPlanProgressByKey,
  makePlanKey,
  planContainsChapter,
  resolveReaderCompletionStatus,
  shouldRecordPlanCompletion,
} from "@/lib/plans/plan-lifecycle";
import { chapterKey, type ChapterRef } from "@/lib/plans/reading-plans";

const JOHN_3: ChapterRef[] = [
  { book: "John", chapter: 1 },
  { book: "John", chapter: 2 },
  { book: "John", chapter: 3 },
];

describe("plan-lifecycle helpers", () => {
  it("builds consistent plan keys for preset, custom, and circle plans", () => {
    expect(makePlanKey("preset", "nt-90")).toBe("preset:nt-90");
    expect(makePlanKey("custom", "abc-123")).toBe("custom:abc-123");
    expect(makePlanKey("circle", "cir-9")).toBe("circle:cir-9");
  });

  it("computes per-plan progress and detects 100% completion", () => {
    const partial = computePlanProgress(
      JOHN_3,
      new Set([chapterKey("John", 1)])
    );
    expect(partial).toEqual({
      completed: 1,
      total: 3,
      pct: 33,
      isComplete: false,
    });

    const full = computePlanProgress(
      JOHN_3,
      new Set([
        chapterKey("John", 1),
        chapterKey("John", 2),
        chapterKey("John", 3),
      ])
    );
    expect(full).toEqual({
      completed: 3,
      total: 3,
      pct: 100,
      isComplete: true,
    });
  });

  it("seeds only overlapping previously read chapters without duplicates", () => {
    const lifetime = new Set([
      chapterKey("John", 1),
      chapterKey("John", 3),
      chapterKey("Romans", 8),
    ]);
    const rows = buildSeededChapterRows(
      "user-1",
      "custom:p1",
      [...JOHN_3, { book: "John", chapter: 1 }],
      lifetime,
      "2026-12-10T18:00:00.000Z"
    );

    expect(rows).toEqual([
      {
        user_id: "user-1",
        plan_key: "custom:p1",
        book: "John",
        chapter: 1,
        completed_at: "2026-12-10T18:00:00.000Z",
      },
      {
        user_id: "user-1",
        plan_key: "custom:p1",
        book: "John",
        chapter: 3,
        completed_at: "2026-12-10T18:00:00.000Z",
      },
    ]);
  });

  it("groups plan_chapter_progress rows by plan_key", () => {
    const grouped = groupPlanProgressByKey([
      { plan_key: "preset:nt-90", book: "Matthew", chapter: 1 },
      { plan_key: "preset:nt-90", book: "Matthew", chapter: 2 },
      { plan_key: "circle:c1", book: "John", chapter: 1 },
    ]);

    expect(grouped.get("preset:nt-90")?.size).toBe(2);
    expect(grouped.get("circle:c1")?.has(chapterKey("John", 1))).toBe(true);
    expect(grouped.get("custom:none")).toBeUndefined();
  });

  it("checks chapter membership in a plan sequence", () => {
    expect(planContainsChapter(JOHN_3, "John", 2)).toBe(true);
    expect(planContainsChapter(JOHN_3, "John", 4)).toBe(false);
    expect(planContainsChapter(JOHN_3, "Romans", 1)).toBe(false);
  });

  it("uses per-plan progress over lifetime history when chapter belongs to an active plan", () => {
    // Restarted plan: lifetime read is true, but active plan has 0% progress
    expect(
      resolveReaderCompletionStatus({
        hasLifetimeRead: true,
        matchingActivePlanKeys: ["preset:nt-90"],
        completedActivePlanKeys: new Set(),
      })
    ).toBe(false);

    // Completed in active plan
    expect(
      resolveReaderCompletionStatus({
        hasLifetimeRead: true,
        matchingActivePlanKeys: ["preset:nt-90"],
        completedActivePlanKeys: new Set(["preset:nt-90"]),
      })
    ).toBe(true);

    // Chapter outside any active plan falls back to lifetime reading_progress
    expect(
      resolveReaderCompletionStatus({
        hasLifetimeRead: true,
        matchingActivePlanKeys: [],
        completedActivePlanKeys: new Set(),
      })
    ).toBe(true);
  });

  it("counts overlapping finished chapters across lifetime and existing plan progress", () => {
    // No overlap -> shouldPrompt is false
    expect(
      countOverlappingFinishedChapters(
        JOHN_3,
        new Set([chapterKey("Romans", 1)]),
        new Set()
      )
    ).toEqual({
      overlapCount: 0,
      totalChapters: 3,
      shouldPrompt: false,
    });

    // Union of lifetime + existing plan progress, deduplicated across duplicate sequence entries
    expect(
      countOverlappingFinishedChapters(
        [...JOHN_3, { book: "John", chapter: 1 }],
        new Set([chapterKey("John", 1), chapterKey("Romans", 8)]),
        new Set([chapterKey("John", 1), chapterKey("John", 2)])
      )
    ).toEqual({
      overlapCount: 2,
      totalChapters: 3,
      shouldPrompt: true,
    });
  });

  it("builds deduplicated keep-finished rows from lifetime and existing plan progress", () => {
    const rows = buildKeepFinishedChapterRows(
      "user-1",
      "preset:gospels-psalms",
      [...JOHN_3, { book: "John", chapter: 2 }],
      new Set([chapterKey("John", 1), chapterKey("Romans", 8)]),
      new Set([chapterKey("John", 1), chapterKey("John", 2)]),
      "2026-12-12T18:00:00.000Z"
    );

    expect(rows).toEqual([
      {
        user_id: "user-1",
        plan_key: "preset:gospels-psalms",
        book: "John",
        chapter: 1,
        completed_at: "2026-12-12T18:00:00.000Z",
      },
      {
        user_id: "user-1",
        plan_key: "preset:gospels-psalms",
        book: "John",
        chapter: 2,
        completed_at: "2026-12-12T18:00:00.000Z",
      },
    ]);
  });

  it("prevents duplicate plan_completions unless the plan was restarted", () => {
    // First-ever completion -> record
    expect(
      shouldRecordPlanCompletion({
        latestCompletionAt: null,
        earliestOtherChapterAt: "2026-12-01T10:00:00.000Z",
      })
    ).toBe(true);

    // Toggled last chapter off & on without restarting (earlier chapters predate latestCompletionAt) -> skip
    expect(
      shouldRecordPlanCompletion({
        latestCompletionAt: "2026-12-10T10:00:00.000Z",
        earliestOtherChapterAt: "2026-12-01T10:00:00.000Z",
      })
    ).toBe(false);

    // Restarted plan (all chapters completed after previous completion) -> record
    expect(
      shouldRecordPlanCompletion({
        latestCompletionAt: "2026-12-10T10:00:00.000Z",
        earliestOtherChapterAt: "2026-12-11T09:00:00.000Z",
      })
    ).toBe(true);

    // 1-chapter plan toggled within 5 min -> skip; after 5 min -> record
    const t0 = new Date("2026-12-10T10:00:00.000Z").getTime();
    expect(
      shouldRecordPlanCompletion({
        latestCompletionAt: "2026-12-10T10:00:00.000Z",
        earliestOtherChapterAt: null,
        nowMs: t0 + 60_000,
      })
    ).toBe(false);
    expect(
      shouldRecordPlanCompletion({
        latestCompletionAt: "2026-12-10T10:00:00.000Z",
        earliestOtherChapterAt: null,
        nowMs: t0 + 10 * 60_000,
      })
    ).toBe(true);
  });
});
