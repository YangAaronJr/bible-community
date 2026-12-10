import { describe, expect, it } from "vitest";
import {
  formatVerseCopyText,
  formatVerseNumberList,
  formatVerseSelectionRef,
  getSelectionRange,
  groupConsecutiveHighlights,
  type RawHighlightRow,
} from "./verse-actions";

describe("verse-actions helpers", () => {
  it("formats single, contiguous, and non-contiguous verse numbers", () => {
    expect(formatVerseNumberList([16])).toBe("16");
    expect(formatVerseNumberList([18, 16, 17])).toBe("16–18");
    expect(formatVerseNumberList([16, 18, 19, 22])).toBe("16, 18–19, 22");
    expect(formatVerseNumberList([])).toBe("");
  });

  it("formats full selection references", () => {
    expect(formatVerseSelectionRef("John", 3, [16])).toBe("John 3:16");
    expect(formatVerseSelectionRef("John", 3, [16, 17])).toBe("John 3:16–17");
    expect(formatVerseSelectionRef("John", 3, [])).toBe("John 3");
  });

  it("computes min/max selection range", () => {
    expect(getSelectionRange([18, 16, 17])).toEqual({ start: 16, end: 18 });
    expect(getSelectionRange([])).toBeNull();
  });

  it("formats quote + reference + translation for 1-tap Copy & Share", () => {
    const single = formatVerseCopyText(
      "John",
      3,
      [{ verse: 16, text: "For God so loved the world." }],
      "BSB"
    );
    expect(single).toBe('"For God so loved the world." — John 3:16 (BSB)');

    const multi = formatVerseCopyText(
      "John",
      3,
      [
        { verse: 17, text: "For God did not send his Son to condemn the world." },
        { verse: 16, text: "For God so loved the world." },
      ],
      "BSB"
    );
    expect(multi).toBe(
      '"For God so loved the world. For God did not send his Son to condemn the world." — John 3:16–17 (BSB)'
    );
  });

  it("groups consecutive highlights of the same color and sorts newest-first", () => {
    const rows: RawHighlightRow[] = [
      {
        id: "h1",
        book: "John",
        chapter: 3,
        verse: 16,
        color: "amber",
        created_at: "2026-12-01T10:00:00Z",
        updated_at: "2026-12-01T10:00:00Z",
      },
      {
        id: "h2",
        book: "John",
        chapter: 3,
        verse: 17,
        color: "amber",
        created_at: "2026-12-01T10:01:00Z",
        updated_at: "2026-12-01T10:01:00Z",
      },
      {
        id: "h3",
        book: "John",
        chapter: 3,
        verse: 18,
        color: "sage",
        created_at: "2026-12-05T09:00:00Z",
        updated_at: "2026-12-05T09:00:00Z",
      },
      {
        id: "h4",
        book: "John",
        chapter: 3,
        verse: 20,
        color: "amber",
        created_at: "2026-12-02T10:00:00Z",
        updated_at: "2026-12-02T10:00:00Z",
      },
    ];

    const grouped = groupConsecutiveHighlights(rows);
    expect(grouped).toHaveLength(3);
    expect(grouped[0]).toMatchObject({
      book: "John",
      chapter: 3,
      verse_start: 18,
      verse_end: 18,
      color: "sage",
    });
    expect(grouped[1]).toMatchObject({
      book: "John",
      chapter: 3,
      verse_start: 20,
      verse_end: 20,
      color: "amber",
    });
    expect(grouped[2]).toMatchObject({
      book: "John",
      chapter: 3,
      verse_start: 16,
      verse_end: 17,
      ids: ["h1", "h2"],
      color: "amber",
    });
  });
});
