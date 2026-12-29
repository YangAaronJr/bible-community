import type { BibleVerse } from "./bible-api";

export type LicensedTranslationId = "ESV" | "NIV" | "NASB2020" | "NASB1995";

export type LicensedProviderKind = "esv" | "youversion";

export interface LicensedTranslationConfig {
  id: LicensedTranslationId;
  provider: LicensedProviderKind;
  name: string;
  youversionBibleId?: number;
}

export const LICENSED_TRANSLATIONS: Record<
  LicensedTranslationId,
  LicensedTranslationConfig
> = {
  ESV: {
    id: "ESV",
    provider: "esv",
    name: "English Standard Version",
  },
  NIV: {
    id: "NIV",
    provider: "youversion",
    name: "New International Version",
    youversionBibleId: 111,
  },
  NASB2020: {
    id: "NASB2020",
    provider: "youversion",
    name: "New American Standard Bible (2020)",
    youversionBibleId: 2692,
  },
  NASB1995: {
    id: "NASB1995",
    provider: "youversion",
    name: "New American Standard Bible (1995)",
    youversionBibleId: 100,
  },
};

export function isLicensedTranslationId(
  value: string | null | undefined
): value is LicensedTranslationId {
  return Boolean(value && value in LICENSED_TRANSLATIONS);
}

/**
 * Decodes HTML entities commonly returned by Scripture HTML endpoints.
 */
export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&rsquo;/gi, "\u2019")
    .replace(/&lsquo;/gi, "\u2018")
    .replace(/&rdquo;/gi, "\u201D")
    .replace(/&ldquo;/gi, "\u201C")
    .replace(/&mdash;/gi, "\u2014")
    .replace(/&ndash;/gi, "\u2013")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) =>
      String.fromCodePoint(parseInt(hex, 16))
    )
    .replace(/&#(\d+);/g, (_, dec: string) =>
      String.fromCodePoint(parseInt(dec, 10))
    );
}

/**
 * Parses Crossway ESV API `/v3/passage/text/` output (`[1] ... [2] ...`)
 * into normalized `BibleVerse[]`.
 */
export function parseEsvPassageText(
  rawText: string,
  book: string,
  chapter: number,
  bookCode: string
): BibleVerse[] {
  if (!rawText || !rawText.trim()) return [];

  const verses: BibleVerse[] = [];
  const pattern = /\[(\d+)\]\s*([\s\S]*?)(?=\[\d+\]|$)/g;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(rawText)) !== null) {
    const verseNum = Number(match[1]);
    const cleaned = match[2]
      .replace(/\s*\(ESV\)\s*$/i, "")
      .replace(/\s+/g, " ")
      .trim();

    if (Number.isInteger(verseNum) && verseNum >= 1 && cleaned.length > 0) {
      verses.push({
        book_id: bookCode,
        book_name: book,
        chapter,
        verse: verseNum,
        text: cleaned,
      });
    }
  }

  return verses;
}

/**
 * Strips balanced `<span>...</span>` elements whose class attribute matches
 * `classPattern`, safely handling nested `<span>` tags inside footnotes.
 */
function stripBalancedSpans(html: string, classPattern: RegExp): string {
  const openTagRegex = /<span\b[^>]*>/gi;
  let result = "";
  let cursor = 0;

  while (cursor < html.length) {
    openTagRegex.lastIndex = cursor;
    const match = openTagRegex.exec(html);
    if (!match) {
      result += html.slice(cursor);
      break;
    }

    const tag = match[0];
    const classMatch = /\bclass="([^"]*)"/i.exec(tag);
    if (!classMatch || !classPattern.test(classMatch[1])) {
      result += html.slice(cursor, match.index + tag.length);
      cursor = match.index + tag.length;
      continue;
    }

    result += html.slice(cursor, match.index);
    let depth = 1;
    let scan = match.index + tag.length;
    const tokenRegex = /<\/?span\b[^>]*>/gi;
    tokenRegex.lastIndex = scan;

    while (depth > 0) {
      const tok = tokenRegex.exec(html);
      if (!tok) {
        scan = html.length;
        break;
      }
      if (tok[0].startsWith("</")) {
        depth--;
      } else {
        depth++;
      }
      scan = tok.index + tok[0].length;
    }
    cursor = scan;
  }

  return result;
}

/**
 * Parses YouVersion Platform `/v1/bibles/{id}/passages/{ref}?format=html`
 * content into normalized `BibleVerse[]`.
 */
export function parseYouVersionHtml(
  rawHtml: string,
  book: string,
  chapter: number,
  bookCode: string
): BibleVerse[] {
  if (!rawHtml || !rawHtml.trim()) return [];

  // Strip section headings, cross-references, and footnote blocks (including nested spans)
  const withoutHeadings = rawHtml.replace(
    /<div[^>]*class="[^"]*\b(?:s\d?|ms\d?|mr|r)\b[^"]*"[^>]*>[\s\S]*?<\/div>/gi,
    " "
  );
  const sanitized = stripBalancedSpans(withoutHeadings, /\b(?:yv-n|note)\b/i);

  const markerRegex =
    /<span[^>]*class="[^"]*\byv-v\b[^"]*"[^>]*\bv="(\d+)"[^>]*>\s*<\/span>/gi;
  const markers: Array<{ verse: number; start: number; end: number }> = [];
  let m: RegExpExecArray | null;

  while ((m = markerRegex.exec(sanitized)) !== null) {
    const verseNum = Number(m[1]);
    if (Number.isInteger(verseNum) && verseNum >= 1) {
      markers.push({
        verse: verseNum,
        start: m.index,
        end: m.index + m[0].length,
      });
    }
  }

  if (markers.length === 0) return [];

  const byVerse = new Map<number, string>();
  const order: number[] = [];

  for (let i = 0; i < markers.length; i++) {
    const cur = markers[i];
    const nextStart = i + 1 < markers.length ? markers[i + 1].start : sanitized.length;
    const rawChunk = sanitized.slice(cur.end, nextStart);

    const text = decodeHtmlEntities(
      rawChunk
        .replace(
          /<span[^>]*class="[^"]*\byv-vlbl\b[^"]*"[^>]*>[\s\S]*?<\/span>/gi,
          ""
        )
        .replace(/<\/(?:div|p|li|blockquote)>|<br\s*\/?>/gi, " ")
        .replace(/<[^>]+>/g, "")
    )
      .replace(/\s+/g, " ")
      .trim();

    if (!text) continue;

    if (byVerse.has(cur.verse)) {
      byVerse.set(cur.verse, `${byVerse.get(cur.verse)} ${text}`);
    } else {
      order.push(cur.verse);
      byVerse.set(cur.verse, text);
    }
  }

  return order.map((verseNum) => ({
    book_id: bookCode,
    book_name: book,
    chapter,
    verse: verseNum,
    text: byVerse.get(verseNum) ?? "",
  }));
}
