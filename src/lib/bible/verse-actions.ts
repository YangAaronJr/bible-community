import type { BibleVerse } from "@/lib/bible/bible-api";
import type { HighlightColor } from "@/lib/types/database";

export interface HighlightColorSpec {
  id: HighlightColor;
  label: string;
  swatchClass: string;
  verseBgClass: string;
  badgeBgClass: string;
}

export const HIGHLIGHT_COLORS: HighlightColorSpec[] = [
  {
    id: "amber",
    label: "Honey",
    swatchClass: "bg-[#F2D58B] border-[#D9B45A] dark:bg-[#B8923A] dark:border-[#D4AE52]",
    verseBgClass: "bg-[#FBF0CE]/85 dark:bg-[#3A311D]/85",
    badgeBgClass: "bg-[#FBF0CE] text-[#8B621B] dark:bg-[#3A311D] dark:text-[#E8C987]",
  },
  {
    id: "sage",
    label: "Sage",
    swatchClass: "bg-[#BDD6C7] border-[#8FB49F] dark:bg-[#5E7F6B] dark:border-[#7C9A82]",
    verseBgClass: "bg-[#E2EFE7]/85 dark:bg-[#223329]/85",
    badgeBgClass: "bg-[#E2EFE7] text-[#3D5A4E] dark:bg-[#223329] dark:text-[#9FC0A8]",
  },
  {
    id: "sky",
    label: "Sky",
    swatchClass: "bg-[#BDD7E8] border-[#8BB3CE] dark:bg-[#4F6F85] dark:border-[#7398B2]",
    verseBgClass: "bg-[#E2EFF7]/85 dark:bg-[#1E2C36]/85",
    badgeBgClass: "bg-[#E2EFF7] text-[#355A73] dark:bg-[#1E2C36] dark:text-[#9EC4DF]",
  },
  {
    id: "rose",
    label: "Clay",
    swatchClass: "bg-[#EBC4BC] border-[#CF998E] dark:bg-[#8E5950] dark:border-[#B2776C]",
    verseBgClass: "bg-[#F7E6E2]/85 dark:bg-[#362220]/85",
    badgeBgClass: "bg-[#F7E6E2] text-[#8A473E] dark:bg-[#362220] dark:text-[#E2ABA2]",
  },
  {
    id: "lavender",
    label: "Lavender",
    swatchClass: "bg-[#D8CBE4] border-[#B4A0C7] dark:bg-[#6E5980] dark:border-[#947BA8]",
    verseBgClass: "bg-[#EFE8F6]/85 dark:bg-[#2B2333]/85",
    badgeBgClass: "bg-[#EFE8F6] text-[#614776] dark:bg-[#2B2333] dark:text-[#C4AAD6]",
  },
];

export const HIGHLIGHT_COLOR_MAP = new Map<HighlightColor, HighlightColorSpec>(
  HIGHLIGHT_COLORS.map((c) => [c.id, c])
);

export function getHighlightSpec(
  color: HighlightColor | null | undefined
): HighlightColorSpec | null {
  if (!color) return null;
  return HIGHLIGHT_COLOR_MAP.get(color) ?? null;
}

/**
 * Formats sorted verse numbers into compact ranges, e.g. [16, 17, 18] -> "16–18",
 * [16, 18, 19] -> "16, 18–19".
 */
export function formatVerseNumberList(verseNumbers: number[]): string {
  const unique = Array.from(new Set(verseNumbers))
    .filter((n) => Number.isInteger(n) && n >= 1)
    .sort((a, b) => a - b);

  if (unique.length === 0) return "";

  const parts: string[] = [];
  let start = unique[0];
  let prev = unique[0];

  for (let i = 1; i < unique.length; i++) {
    const curr = unique[i];
    if (curr === prev + 1) {
      prev = curr;
    } else {
      parts.push(start === prev ? `${start}` : `${start}–${prev}`);
      start = curr;
      prev = curr;
    }
  }
  parts.push(start === prev ? `${start}` : `${start}–${prev}`);

  return parts.join(", ");
}

export function formatVerseSelectionRef(
  book: string,
  chapter: number,
  verseNumbers: number[]
): string {
  const list = formatVerseNumberList(verseNumbers);
  if (!list) return `${book} ${chapter}`;
  return `${book} ${chapter}:${list}`;
}

export function getSelectionRange(
  verseNumbers: number[]
): { start: number; end: number } | null {
  const valid = verseNumbers.filter((n) => Number.isInteger(n) && n >= 1);
  if (valid.length === 0) return null;
  return {
    start: Math.min(...valid),
    end: Math.max(...valid),
  };
}

/**
 * Formats selected verses for 1-tap Copy & Share:
 * "\"For God so loved...\" — John 3:16 (BSB)"
 */
export function formatVerseCopyText(
  book: string,
  chapter: number,
  selectedVerses: Pick<BibleVerse, "verse" | "text">[],
  translationId: string
): string {
  const sorted = [...selectedVerses].sort((a, b) => a.verse - b.verse);
  if (sorted.length === 0) return "";
  const combinedText = sorted
    .map((v) => v.text.trim())
    .filter(Boolean)
    .join(" ");
  const ref = formatVerseSelectionRef(
    book,
    chapter,
    sorted.map((v) => v.verse)
  );
  return `"${combinedText}" — ${ref} (${translationId})`;
}

export interface RawHighlightRow {
  id: string;
  book: string;
  chapter: number;
  verse: number;
  color: HighlightColor;
  created_at: string;
  updated_at: string;
}

export interface GroupedHighlightItem {
  key: string;
  ids: string[];
  book: string;
  chapter: number;
  verse_start: number;
  verse_end: number;
  verses: number[];
  color: HighlightColor;
  updated_at: string;
}

/**
 * Groups consecutive highlighted verses of the same book, chapter, and color
 * into a single passage entry sorted newest-first by latest updated_at.
 */
export function groupConsecutiveHighlights(
  rows: RawHighlightRow[]
): GroupedHighlightItem[] {
  if (rows.length === 0) return [];

  const byChapterColor = new Map<string, RawHighlightRow[]>();
  for (const row of rows) {
    const bucketKey = `${row.book}::${row.chapter}::${row.color}`;
    const list = byChapterColor.get(bucketKey);
    if (list) {
      list.push(row);
    } else {
      byChapterColor.set(bucketKey, [row]);
    }
  }

  const groups: GroupedHighlightItem[] = [];

  for (const list of byChapterColor.values()) {
    const sorted = [...list].sort((a, b) => a.verse - b.verse);
    let current: RawHighlightRow[] = [sorted[0]];

    const flush = (chunk: RawHighlightRow[]) => {
      const first = chunk[0];
      const last = chunk[chunk.length - 1];
      let latestUpdated = first.updated_at;
      for (const item of chunk) {
        if ((Date.parse(item.updated_at) || 0) > (Date.parse(latestUpdated) || 0)) {
          latestUpdated = item.updated_at;
        }
      }
      groups.push({
        key: `${first.book}:${first.chapter}:${first.verse}-${last.verse}:${first.color}`,
        ids: chunk.map((c) => c.id),
        book: first.book,
        chapter: first.chapter,
        verse_start: first.verse,
        verse_end: last.verse,
        verses: chunk.map((c) => c.verse),
        color: first.color,
        updated_at: latestUpdated,
      });
    };

    for (let i = 1; i < sorted.length; i++) {
      const prev = current[current.length - 1];
      if (sorted[i].verse === prev.verse + 1) {
        current.push(sorted[i]);
      } else {
        flush(current);
        current = [sorted[i]];
      }
    }
    flush(current);
  }

  return groups.sort((a, b) => {
    const timeA = Date.parse(a.updated_at) || 0;
    const timeB = Date.parse(b.updated_at) || 0;
    if (timeB !== timeA) return timeB - timeA;
    return a.key.localeCompare(b.key);
  });
}
