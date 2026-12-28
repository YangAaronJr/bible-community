import { BIBLE_BOOKS } from "@/lib/plans/reading-plans";

export interface CircleWeeklyAnchor {
  circle_id: string;
  book: string;
  chapter: number;
  verse_start: number;
  verse_end: number;
  note: string | null;
  pinned_by: string;
  updated_at: string;
}

export const MAX_ANCHOR_VERSE_SPAN = 10;

/**
 * Formats a pinned verse reference (e.g. "John 15:5" or "Philippians 4:6–7").
 */
export function formatAnchorReference(input: {
  book: string;
  chapter: number;
  verseStart: number;
  verseEnd: number;
}): string {
  const base = `${input.book} ${input.chapter}:${input.verseStart}`;
  if (input.verseEnd > input.verseStart) {
    return `${base}–${input.verseEnd}`;
  }
  return base;
}

/**
 * Builds the 1-tap Reader deep link for a pinned verse.
 */
export function buildAnchorReaderHref(input: {
  book: string;
  chapter: number;
  verseStart: number;
}): string {
  return `/reader?book=${encodeURIComponent(input.book)}&chapter=${input.chapter}&verse=${input.verseStart}`;
}

/**
 * Extracts and joins verse text for `[verseStart, verseEnd]` from chapter verses.
 */
export function extractAnchorVerseText(
  verses: ReadonlyArray<{ verse: number; text: string }>,
  verseStart: number,
  verseEnd: number
): string {
  const start = Math.max(1, Math.min(verseStart, verseEnd));
  const end = Math.max(start, verseEnd);
  return verses
    .filter((v) => v.verse >= start && v.verse <= end)
    .map((v) => v.text.trim())
    .filter(Boolean)
    .join(" ");
}

/**
 * Validates book, chapter, and verse range before saving a Circle weekly anchor.
 */
export function validateAnchorInput(input: {
  book: string;
  chapter: number;
  verseStart: number;
  verseEnd: number;
}): string | null {
  const found = BIBLE_BOOKS.find((b) => b.name === input.book);
  if (!found) {
    return "Please choose a valid Bible book.";
  }
  if (
    !Number.isInteger(input.chapter) ||
    input.chapter < 1 ||
    input.chapter > found.chapters
  ) {
    return `${found.name} has ${found.chapters} ${found.chapters === 1 ? "chapter" : "chapters"}.`;
  }
  if (
    !Number.isInteger(input.verseStart) ||
    input.verseStart < 1 ||
    input.verseStart > 176
  ) {
    return "Please enter a valid starting verse.";
  }
  if (
    !Number.isInteger(input.verseEnd) ||
    input.verseEnd < input.verseStart ||
    input.verseEnd > 176
  ) {
    return "Ending verse must be greater than or equal to the starting verse.";
  }
  if (input.verseEnd - input.verseStart + 1 > MAX_ANCHOR_VERSE_SPAN) {
    return `Keep the pinned passage to ${MAX_ANCHOR_VERSE_SPAN} verses or fewer.`;
  }
  return null;
}
