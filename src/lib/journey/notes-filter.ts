import { BIBLE_BOOKS } from "@/lib/plans/reading-plans";

export interface JourneyNoteItem {
  id: string;
  book: string;
  chapter: number;
  verse_start: number;
  verse_end: number;
  content: string;
  created_at: string;
}

export function formatVerseRef(verseStart: number, verseEnd: number): string {
  if (verseEnd > verseStart) {
    return `v. ${verseStart}–${verseEnd}`;
  }
  return `v. ${verseStart}`;
}

export function formatNoteDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const BOOK_ORDER = new Map<string, number>(
  BIBLE_BOOKS.map((book, idx) => [book.name, idx])
);

export function getAvailableNoteBooks(
  notes: JourneyNoteItem[]
): Array<{ book: string; count: number }> {
  const counts = new Map<string, number>();
  for (const note of notes) {
    counts.set(note.book, (counts.get(note.book) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([book, count]) => ({ book, count }))
    .sort((a, b) => {
      const orderA = BOOK_ORDER.get(a.book) ?? Number.MAX_SAFE_INTEGER;
      const orderB = BOOK_ORDER.get(b.book) ?? Number.MAX_SAFE_INTEGER;
      if (orderA !== orderB) return orderA - orderB;
      return a.book.localeCompare(b.book);
    });
}

export function filterAndSortNotes(
  notes: JourneyNoteItem[],
  options: { query?: string; book?: string }
): JourneyNoteItem[] {
  const trimmedQuery = (options.query ?? "").trim().toLowerCase();
  const selectedBook = options.book && options.book !== "all" ? options.book : null;

  return notes
    .filter((note) => {
      if (selectedBook && note.book !== selectedBook) {
        return false;
      }
      if (!trimmedQuery) return true;

      const refCompact = `${note.book} ${note.chapter}:${note.verse_start}`.toLowerCase();
      const refChapter = `${note.book} ${note.chapter}`.toLowerCase();
      return (
        note.content.toLowerCase().includes(trimmedQuery) ||
        note.book.toLowerCase().includes(trimmedQuery) ||
        refChapter.includes(trimmedQuery) ||
        refCompact.includes(trimmedQuery)
      );
    })
    .sort((a, b) => {
      const timeA = Date.parse(a.created_at) || 0;
      const timeB = Date.parse(b.created_at) || 0;
      if (timeB !== timeA) return timeB - timeA;
      return a.id.localeCompare(b.id);
    });
}
