import { describe, expect, it } from "vitest";
import { resolveTrackSequence } from "@/lib/plans/reading-plans";
import {
  buildRemembranceMosaic,
  deriveShortWhisperLabel,
  getCompletedCirclePlanBooks,
} from "./remembrance";

describe("remembrance", () => {
  it("detects completed books as a Circle calendar plan progresses", () => {
    // Philippians (4 ch) + Colossians (4 ch) = 8 chapters, 1 ch/day, no rest days
    const seq = resolveTrackSequence("Philippians, Colossians");

    // Day 3 (Dec 30): only 2 prior chapters completed -> no book finished yet
    expect(
      getCompletedCirclePlanBooks({
        sequence: seq,
        chaptersPerDay: 1,
        restDays: [],
        startDate: "2026-12-28",
        today: new Date(2026, 11, 30),
      })
    ).toEqual([]);

    // Day 5 (Jan 1): 4 prior chapters completed -> Philippians finished!
    expect(
      getCompletedCirclePlanBooks({
        sequence: seq,
        chaptersPerDay: 1,
        restDays: [],
        startDate: "2026-12-28",
        today: new Date(2027, 0, 1),
      })
    ).toEqual([
      {
        book: "Philippians",
        chapterCount: 4,
        milestoneKey: "2026-12-28::Philippians",
      },
    ]);

    // After plan finishes (Jan 5): both Philippians & Colossians finished!
    expect(
      getCompletedCirclePlanBooks({
        sequence: seq,
        chaptersPerDay: 1,
        restDays: [],
        startDate: "2026-12-28",
        today: new Date(2027, 0, 5),
      })
    ).toEqual([
      {
        book: "Philippians",
        chapterCount: 4,
        milestoneKey: "2026-12-28::Philippians",
      },
      {
        book: "Colossians",
        chapterCount: 4,
        milestoneKey: "2026-12-28::Colossians",
      },
    ]);
  });

  it("derives concise whisper labels for mosaic tiles", () => {
    expect(deriveShortWhisperLabel("Philippians")).toBe("Philippians");
    expect(
      deriveShortWhisperLabel("Mom's surgery went smoothly and ahead of schedule", 22)
    ).toBe("Mom's surgery went");
  });

  it("builds a sorted mosaic combining answered prayers, praises, and book milestones", () => {
    const members = new Map([
      ["u1", "Hannah Park"],
      ["u2", "Daniel Kim"],
    ]);
    const items = buildRemembranceMosaic({
      answeredPrayers: [
        {
          id: "p1",
          user_id: "u1",
          content: "Pray for mom's surgery",
          praiseNote: "Surgery went smoothly!",
          created_at: "2026-12-20T10:00:00Z",
          answeredAt: "2026-12-22T10:00:00Z",
          updates: [
            {
              id: "u-1",
              kind: "update",
              content: "Heading into pre-op now.",
              created_at: "2026-12-21T09:00:00Z",
            },
            {
              id: "u-2",
              kind: "answered",
              content: "Surgery went smoothly!",
              created_at: "2026-12-22T10:00:00Z",
            },
          ],
        },
      ],
      persistedStones: [
        {
          id: "s1",
          created_by: "u2",
          kind: "praise",
          title: "Peace in finals",
          body: "Felt God's quiet steadiness.",
          milestone_key: null,
          created_at: "2026-12-25T10:00:00Z",
        },
        {
          id: "s2",
          created_by: "u1",
          kind: "milestone",
          title: "Philippians",
          body: "Finished all 4 chapters together.",
          milestone_key: "2026-12-01::Philippians",
          created_at: "2026-12-14T10:00:00Z",
        },
      ],
      memberNames: members,
      circleName: "Oak Fellowship",
      currentUserId: "u2",
    });

    expect(items.map((i) => i.kind)).toEqual(["praise", "answered", "milestone"]);
    expect(items[0].canDelete).toBe(true);
    expect(items[1].originalRequest).toBe("Pray for mom's surgery");
    expect(items[1].timeline.map((t) => t.kind)).toEqual(["update", "answered"]);
    expect(items[2].authorName).toBe("Oak Fellowship");
    expect(items[2].canDelete).toBe(false);
  });
});
