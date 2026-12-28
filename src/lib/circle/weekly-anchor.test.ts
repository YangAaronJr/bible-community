import { describe, expect, it } from "vitest";
import {
  buildAnchorReaderHref,
  extractAnchorVerseText,
  formatAnchorReference,
  validateAnchorInput,
} from "./weekly-anchor";

describe("weekly-anchor", () => {
  it("formats single-verse and multi-verse references", () => {
    expect(
      formatAnchorReference({
        book: "John",
        chapter: 15,
        verseStart: 5,
        verseEnd: 5,
      })
    ).toBe("John 15:5");

    expect(
      formatAnchorReference({
        book: "Philippians",
        chapter: 4,
        verseStart: 6,
        verseEnd: 7,
      })
    ).toBe("Philippians 4:6–7");
  });

  it("builds URL-safe Reader deep links", () => {
    expect(
      buildAnchorReaderHref({
        book: "1 Thessalonians",
        chapter: 5,
        verseStart: 11,
      })
    ).toBe("/reader?book=1%20Thessalonians&chapter=5&verse=11");
  });

  it("extracts and joins verses in range cleanly", () => {
    const verses = [
      { verse: 4, text: "Rejoice in the Lord always." },
      { verse: 5, text: "Let your gentleness be evident to all." },
      { verse: 6, text: "Do not be anxious about anything." },
    ];
    expect(extractAnchorVerseText(verses, 4, 5)).toBe(
      "Rejoice in the Lord always. Let your gentleness be evident to all."
    );
    expect(extractAnchorVerseText(verses, 9, 10)).toBe("");
  });

  it("validates book, chapter bounds, and max 10-verse span", () => {
    expect(
      validateAnchorInput({
        book: "John",
        chapter: 15,
        verseStart: 5,
        verseEnd: 5,
      })
    ).toBeNull();
    expect(
      validateAnchorInput({
        book: "NotABook",
        chapter: 1,
        verseStart: 1,
        verseEnd: 1,
      })
    ).toContain("valid Bible book");
    expect(
      validateAnchorInput({
        book: "Philippians",
        chapter: 9,
        verseStart: 1,
        verseEnd: 1,
      })
    ).toContain("4 chapters");
    expect(
      validateAnchorInput({
        book: "Psalms",
        chapter: 23,
        verseStart: 5,
        verseEnd: 3,
      })
    ).toContain("greater than or equal");
    expect(
      validateAnchorInput({
        book: "Psalms",
        chapter: 119,
        verseStart: 1,
        verseEnd: 15,
      })
    ).toContain("10 verses or fewer");
  });
});
