import { describe, expect, it } from "vitest";
import {
  filterFellowshipNotes,
  formatFellowshipSourceLabel,
  formatVerseRangeShort,
  getUniqueAuthors,
  isFellowshipNote,
  matchesFellowshipFilter,
  partitionChapterNotes,
  type FellowshipNoteLike,
} from "./fellowship-margins";

function makeNote(
  overrides: Partial<FellowshipNoteLike> = {}
): FellowshipNoteLike {
  return {
    id: "n-1",
    user_id: "u-friend",
    author_name: "Hannah",
    author_avatar_url: "https://example.com/hannah.jpg",
    circle_id: null,
    verse_start: 1,
    verse_end: 1,
    visibility: "friends",
    target_circle_ids: [],
    created_at: "2026-12-20T10:00:00Z",
    ...overrides,
  };
}

describe("fellowship-margins helpers", () => {
  it("identifies fellowship notes vs own and private notes", () => {
    expect(isFellowshipNote(makeNote({ user_id: "u-me" }), "u-me")).toBe(false);
    expect(
      isFellowshipNote(makeNote({ user_id: "u-other", visibility: "private" }), "u-me")
    ).toBe(false);
    expect(
      isFellowshipNote(makeNote({ user_id: "u-other", visibility: "friends" }), "u-me")
    ).toBe(true);
    expect(
      isFellowshipNote(
        makeNote({ user_id: "u-other", visibility: "friends_and_circles" }),
        "u-me"
      )
    ).toBe(true);
  });

  it("partitions chapter notes cleanly into own vs fellowship", () => {
    const notes = [
      makeNote({ id: "1", user_id: "u-me", visibility: "private" }),
      makeNote({ id: "2", user_id: "u-me", visibility: "friends" }),
      makeNote({ id: "3", user_id: "u-a", visibility: "friends" }),
      makeNote({
        id: "4",
        user_id: "u-b",
        visibility: "circles",
        target_circle_ids: ["c-1"],
      }),
      makeNote({ id: "5", user_id: "u-c", visibility: "private" }),
    ];

    const { ownNotes, fellowshipNotes } = partitionChapterNotes(notes, "u-me");
    expect(ownNotes.map((n) => n.id)).toEqual(["1", "2"]);
    expect(fellowshipNotes.map((n) => n.id)).toEqual(["3", "4"]);
  });

  it("filters fellowship notes by all, friends, and specific circle", () => {
    const friendsOnly = makeNote({
      id: "f1",
      visibility: "friends",
      verse_start: 5,
      verse_end: 5,
    });
    const circleOne = makeNote({
      id: "c1",
      visibility: "circles",
      circle_id: "circle-1",
      target_circle_ids: ["circle-1"],
      verse_start: 2,
      verse_end: 4,
    });
    const both = makeNote({
      id: "fc",
      visibility: "friends_and_circles",
      circle_id: "circle-2",
      target_circle_ids: ["circle-2"],
      verse_start: 2,
      verse_end: 2,
    });
    const legacyCircle = makeNote({
      id: "legacy",
      visibility: "circles",
      circle_id: "circle-1",
      target_circle_ids: [],
      verse_start: 10,
      verse_end: 10,
    });

    const all = [friendsOnly, circleOne, both, legacyCircle];

    // Canonical reading order: v2, v2-4, v5, v10
    expect(filterFellowshipNotes(all, { kind: "all" }).map((n) => n.id)).toEqual([
      "fc",
      "c1",
      "f1",
      "legacy",
    ]);

    expect(
      filterFellowshipNotes(all, { kind: "friends" }).map((n) => n.id)
    ).toEqual(["fc", "f1"]);

    expect(
      filterFellowshipNotes(all, {
        kind: "circle",
        circleId: "circle-1",
      }).map((n) => n.id)
    ).toEqual(["c1", "legacy"]);

    expect(
      matchesFellowshipFilter(friendsOnly, {
        kind: "circle",
        circleId: "circle-1",
      })
    ).toBe(false);
  });

  it("deduplicates authors and reports overflow count", () => {
    const notes = [
      makeNote({ id: "1", user_id: "u1", author_name: "Hannah" }),
      makeNote({ id: "2", user_id: "u1", author_name: "Hannah" }),
      makeNote({ id: "3", user_id: "u2", author_name: "Daniel" }),
      makeNote({ id: "4", user_id: "u3", author_name: "Ruth" }),
      makeNote({ id: "5", user_id: "u4", author_name: "Peter" }),
    ];

    const result = getUniqueAuthors(notes, 3);
    expect(result.authors.map((a) => a.name)).toEqual([
      "Hannah",
      "Daniel",
      "Ruth",
    ]);
    expect(result.overflowCount).toBe(1);
  });

  it("formats source labels and short verse ranges", () => {
    const circles = new Map([
      ["c1", "Morning Grace"],
      ["c2", "House Group"],
    ]);

    expect(
      formatFellowshipSourceLabel(makeNote({ visibility: "friends" }), circles)
    ).toBe("Friends");
    expect(
      formatFellowshipSourceLabel(
        makeNote({ visibility: "circles", target_circle_ids: ["c1"] }),
        circles
      )
    ).toBe("Morning Grace");
    expect(
      formatFellowshipSourceLabel(
        makeNote({
          visibility: "friends_and_circles",
          target_circle_ids: ["c1", "c2"],
        }),
        circles
      )
    ).toBe("Friends · Morning Grace, House Group");

    expect(formatVerseRangeShort(3, 3)).toBe("v. 3");
    expect(formatVerseRangeShort(3, 5)).toBe("vv. 3–5");
  });
});
