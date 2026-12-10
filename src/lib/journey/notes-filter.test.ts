import { describe, expect, it } from "vitest";
import {
  filterAndSortNotes,
  formatVerseRef,
  getAvailableNoteBooks,
  type JourneyNoteItem,
} from "./notes-filter";

const SAMPLE_NOTES: JourneyNoteItem[] = [
  {
    id: "n1",
    book: "John",
    chapter: 3,
    verse_start: 16,
    verse_end: 17,
    content: "God so loved the world.",
    created_at: "2026-11-10T12:00:00.000Z",
  },
  {
    id: "n2",
    book: "Psalms",
    chapter: 23,
    verse_start: 1,
    verse_end: 1,
    content: "The Lord is my shepherd, I shall not want.",
    created_at: "2026-12-01T08:30:00.000Z",
  },
  {
    id: "n3",
    book: "John",
    chapter: 1,
    verse_start: 1,
    verse_end: 5,
    content: "In the beginning was the Word and the light shines.",
    created_at: "2026-11-25T15:45:00.000Z",
  },
];

describe("journey notes filter helpers", () => {
  it("formats single and range verse references", () => {
    expect(formatVerseRef(16, 16)).toBe("v. 16");
    expect(formatVerseRef(16, 18)).toBe("v. 16–18");
  });

  it("lists unique books with counts in canonical Bible order", () => {
    expect(getAvailableNoteBooks(SAMPLE_NOTES)).toEqual([
      { book: "Psalms", count: 1 },
      { book: "John", count: 2 },
    ]);
  });

  it("sorts notes newest-first by default", () => {
    const result = filterAndSortNotes(SAMPLE_NOTES, {});
    expect(result.map((n) => n.id)).toEqual(["n2", "n3", "n1"]);
  });

  it("filters by book", () => {
    const result = filterAndSortNotes(SAMPLE_NOTES, { book: "John" });
    expect(result.map((n) => n.id)).toEqual(["n3", "n1"]);
  });

  it("filters by keyword across content, book, and chapter/verse reference", () => {
    expect(
      filterAndSortNotes(SAMPLE_NOTES, { query: "shepherd" }).map((n) => n.id)
    ).toEqual(["n2"]);

    expect(
      filterAndSortNotes(SAMPLE_NOTES, { query: "john 3:16" }).map((n) => n.id)
    ).toEqual(["n1"]);

    expect(
      filterAndSortNotes(SAMPLE_NOTES, { query: "JOHN 1" }).map((n) => n.id)
    ).toEqual(["n3"]);
  });

  it("combines book and keyword filters", () => {
    const result = filterAndSortNotes(SAMPLE_NOTES, {
      book: "John",
      query: "word",
    });
    expect(result.map((n) => n.id)).toEqual(["n3"]);
  });
});
