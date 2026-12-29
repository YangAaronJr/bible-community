import {
  buildChapterCacheKey,
  clearMemoryChapterCache,
  getCachedChapter,
  setCachedChapter,
} from "./chapter-cache";
import { isLicensedTranslationId } from "./licensed-providers";

export type BibleTranslationId =
  | "BSB"
  | "NIV"
  | "ESV"
  | "NASB2020"
  | "NASB1995"
  | "WEB"
  | "NET"
  | "LEB"
  | "FBV"
  | "LSV"
  | "KJV"
  | "ASV"
  | "YLT";

export type BibleTranslationCategory = "modern" | "literal" | "classic";

export interface BibleTranslationMeta {
  id: BibleTranslationId;
  shortLabel: string;
  name: string;
  helloaoId?: string;
  provider?: "helloao" | "licensed";
  bibleApiFallbackId: "web" | "kjv";
  category: BibleTranslationCategory;
  licenseLabel: string;
  attributionText: string;
  sourceUrl: string;
  hasAudio?: boolean;
}

export const BIBLE_TRANSLATIONS: BibleTranslationMeta[] = [
  {
    id: "BSB",
    shortLabel: "BSB",
    name: "Berean Standard Bible",
    helloaoId: "BSB",
    provider: "helloao",
    bibleApiFallbackId: "web",
    category: "modern",
    licenseLabel: "Public Domain (CC0)",
    attributionText: "Berean Standard Bible (BSB) · Public Domain",
    sourceUrl: "https://berean.bible/",
    hasAudio: true,
  },
  {
    id: "NIV",
    shortLabel: "NIV",
    name: "New International Version",
    provider: "licensed",
    bibleApiFallbackId: "kjv",
    category: "modern",
    licenseLabel: "Licensed · Biblica",
    attributionText:
      "Scripture quotations taken from The Holy Bible, New International Version® NIV®. Copyright © 1973, 1978, 1984, 2011 by Biblica, Inc.® Used by permission. All rights reserved worldwide.",
    sourceUrl: "https://www.biblica.com/",
  },
  {
    id: "WEB",
    shortLabel: "WEB",
    name: "World English Bible",
    helloaoId: "ENGWEBP",
    provider: "helloao",
    bibleApiFallbackId: "web",
    category: "modern",
    licenseLabel: "Public Domain",
    attributionText: "World English Bible (WEB) · Public Domain",
    sourceUrl: "https://worldenglish.bible/",
  },
  {
    id: "NET",
    shortLabel: "NET",
    name: "NET Bible",
    helloaoId: "eng_net",
    provider: "helloao",
    bibleApiFallbackId: "web",
    category: "modern",
    licenseLabel: "Free Use · Bible.org",
    attributionText: "NET Bible® copyright ©1996-2017 by Biblical Studies Press, L.L.C.",
    sourceUrl: "https://netbible.org/",
  },
  {
    id: "FBV",
    shortLabel: "FBV",
    name: "Free Bible Version",
    helloaoId: "eng_fbv",
    provider: "helloao",
    bibleApiFallbackId: "web",
    category: "modern",
    licenseLabel: "CC BY-SA 4.0",
    attributionText: "Free Bible Version (FBV) · Dr. Jonathan Gallagher · CC BY-SA 4.0",
    sourceUrl: "https://www.freebibleversion.org/",
  },
  {
    id: "ESV",
    shortLabel: "ESV",
    name: "English Standard Version",
    provider: "licensed",
    bibleApiFallbackId: "kjv",
    category: "literal",
    licenseLabel: "Licensed · Crossway",
    attributionText:
      "Scripture quotations are from the ESV® Bible (The Holy Bible, English Standard Version®), © 2001 by Crossway, a publishing ministry of Good News Publishers. Used by permission. All rights reserved.",
    sourceUrl: "https://www.esv.org/",
  },
  {
    id: "NASB2020",
    shortLabel: "NASB",
    name: "New American Standard Bible (2020)",
    provider: "licensed",
    bibleApiFallbackId: "kjv",
    category: "literal",
    licenseLabel: "Licensed · Lockman",
    attributionText:
      "Scripture quotations taken from the (NASB®) New American Standard Bible®, Copyright © 1960, 1971, 1977, 1995, 2020 by The Lockman Foundation. Used by permission. All rights reserved.",
    sourceUrl: "https://www.lockman.org/",
  },
  {
    id: "NASB1995",
    shortLabel: "NASB95",
    name: "New American Standard Bible (1995)",
    provider: "licensed",
    bibleApiFallbackId: "kjv",
    category: "literal",
    licenseLabel: "Licensed · Lockman",
    attributionText:
      "Scripture quotations taken from the (NASB®) New American Standard Bible®, Copyright © 1960, 1971, 1977, 1995 by The Lockman Foundation. Used by permission. All rights reserved.",
    sourceUrl: "https://www.lockman.org/",
  },
  {
    id: "LEB",
    shortLabel: "LEB",
    name: "Lexham English Bible",
    helloaoId: "eng_leb",
    provider: "helloao",
    bibleApiFallbackId: "web",
    category: "literal",
    licenseLabel: "Free Use · Faithlife",
    attributionText: "Lexham English Bible (LEB) · Copyright 2012 Logos Bible Software",
    sourceUrl: "https://lexhampress.com/LEB",
  },
  {
    id: "LSV",
    shortLabel: "LSV",
    name: "Literal Standard Version",
    helloaoId: "eng_lsv",
    provider: "helloao",
    bibleApiFallbackId: "web",
    category: "literal",
    licenseLabel: "CC BY-SA 4.0",
    attributionText: "Literal Standard Version (LSV) · Covenant Press · CC BY-SA 4.0",
    sourceUrl: "https://www.lsvbible.com/",
  },
  {
    id: "KJV",
    shortLabel: "KJV",
    name: "King James Version",
    helloaoId: "eng_kjv",
    provider: "helloao",
    bibleApiFallbackId: "kjv",
    category: "classic",
    licenseLabel: "Public Domain",
    attributionText: "King James Version (KJV) · Public Domain",
    sourceUrl: "https://ebible.org/Scriptures/details.php?id=eng-kjv2006",
    hasAudio: true,
  },
  {
    id: "ASV",
    shortLabel: "ASV",
    name: "American Standard Version (1901)",
    helloaoId: "eng_asv",
    provider: "helloao",
    bibleApiFallbackId: "web",
    category: "classic",
    licenseLabel: "Public Domain",
    attributionText: "American Standard Version (ASV 1901) · Public Domain",
    sourceUrl: "https://ebible.org/Scriptures/details.php?id=eng-asv",
  },
  {
    id: "YLT",
    shortLabel: "YLT",
    name: "Young's Literal Translation",
    helloaoId: "eng_ylt",
    provider: "helloao",
    bibleApiFallbackId: "kjv",
    category: "classic",
    licenseLabel: "Public Domain",
    attributionText: "Young's Literal Translation (YLT 1898) · Public Domain",
    sourceUrl: "https://ebible.org/Scriptures/details.php?id=engylt",
  },
];

const VALID_TRANSLATION_IDS = new Set<string>(
  BIBLE_TRANSLATIONS.map((t) => t.id)
);

export const DEFAULT_TRANSLATION: BibleTranslationId = "BSB";
export const TRANSLATION_STORAGE_KEY = "selah_bible_translation";

export function isValidTranslation(
  value: string | null
): value is BibleTranslationId {
  return typeof value === "string" && VALID_TRANSLATION_IDS.has(value);
}

export function getTranslationMeta(
  id: BibleTranslationId | string
): BibleTranslationMeta {
  return (
    BIBLE_TRANSLATIONS.find((t) => t.id === id) || BIBLE_TRANSLATIONS[0]
  );
}

export interface BibleVerse {
  book_id: string;
  book_name: string;
  chapter: number;
  verse: number;
  text: string;
}

export interface BibleChapterResponse {
  reference: string;
  verses: BibleVerse[];
  text: string;
  translation_id: string;
  translation_name: string;
  audioLinks?: Record<string, string>;
}

/**
 * bible-api.com interprets "<Book> 1" on single-chapter books as "<Book> 1:1" (only verse 1).
 * Specifying the explicit verse range for the 5 single-chapter books ensures the full chapter is returned.
 */
const SINGLE_CHAPTER_VERSE_COUNTS: Record<string, number> = {
  Obadiah: 21,
  Philemon: 25,
  "2 John": 13,
  "3 John": 14,
  Jude: 25,
};

export const BOOK_TO_USFM: Record<string, string> = {
  Genesis: "GEN",
  Exodus: "EXO",
  Leviticus: "LEV",
  Numbers: "NUM",
  Deuteronomy: "DEU",
  Joshua: "JOS",
  Judges: "JDG",
  Ruth: "RUT",
  "1 Samuel": "1SA",
  "2 Samuel": "2SA",
  "1 Kings": "1KI",
  "2 Kings": "2KI",
  "1 Chronicles": "1CH",
  "2 Chronicles": "2CH",
  Ezra: "EZR",
  Nehemiah: "NEH",
  Esther: "EST",
  Job: "JOB",
  Psalms: "PSA",
  Proverbs: "PRO",
  Ecclesiastes: "ECC",
  "Song of Solomon": "SNG",
  Isaiah: "ISA",
  Jeremiah: "JER",
  Lamentations: "LAM",
  Ezekiel: "EZK",
  Daniel: "DAN",
  Hosea: "HOS",
  Joel: "JOL",
  Amos: "AMO",
  Obadiah: "OBA",
  Jonah: "JON",
  Micah: "MIC",
  Nahum: "NAM",
  Habakkuk: "HAB",
  Zephaniah: "ZEP",
  Haggai: "HAG",
  Zechariah: "ZEC",
  Malachi: "MAL",
  Matthew: "MAT",
  Mark: "MRK",
  Luke: "LUK",
  John: "JHN",
  Acts: "ACT",
  Romans: "ROM",
  "1 Corinthians": "1CO",
  "2 Corinthians": "2CO",
  Galatians: "GAL",
  Ephesians: "EPH",
  Philippians: "PHP",
  Colossians: "COL",
  "1 Thessalonians": "1TH",
  "2 Thessalonians": "2TH",
  "1 Timothy": "1TI",
  "2 Timothy": "2TI",
  Titus: "TIT",
  Philemon: "PHM",
  Hebrews: "HEB",
  James: "JAS",
  "1 Peter": "1PE",
  "2 Peter": "2PE",
  "1 John": "1JN",
  "2 John": "2JN",
  "3 John": "3JN",
  Jude: "JUD",
  Revelation: "REV",
};

interface HelloAoVerseItem {
  type?: string;
  number?: number;
  content?: unknown[];
}

interface HelloAoChapterPayload {
  translation?: { id?: string; shortName?: string; name?: string };
  book?: { id?: string; name?: string };
  chapter?: { number?: number; content?: HelloAoVerseItem[] };
  thisChapterAudioLinks?: Record<string, unknown>;
}

export function extractVerseText(content: unknown[]): string {
  const parts: string[] = [];
  for (const part of content) {
    if (typeof part === "string") {
      parts.push(part);
    } else if (part && typeof part === "object") {
      const obj = part as { text?: unknown };
      if (typeof obj.text === "string") {
        parts.push(obj.text);
      }
    }
  }
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

function sanitizeAudioLinks(
  raw: Record<string, unknown> | undefined
): Record<string, string> | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const cleaned: Record<string, string> = {};
  for (const [narrator, url] of Object.entries(raw)) {
    if (
      typeof url === "string" &&
      (url.startsWith("https://") || url.startsWith("http://"))
    ) {
      cleaned[narrator] = url;
    }
  }
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

function getFallbackTranslationMeta(
  fallbackId: BibleTranslationMeta["bibleApiFallbackId"]
): BibleTranslationMeta {
  const targetId: BibleTranslationId = fallbackId === "kjv" ? "KJV" : "WEB";
  return getTranslationMeta(targetId);
}

export function clearChapterCache(): void {
  clearMemoryChapterCache();
}

async function fetchFromHelloAo(
  book: string,
  chapter: number,
  meta: BibleTranslationMeta
): Promise<BibleChapterResponse> {
  const usfmId = BOOK_TO_USFM[book];
  if (!usfmId || !meta.helloaoId) {
    throw new Error(`Unsupported HelloAO mapping for ${book} (${meta.id}).`);
  }

  const url = `https://bible.helloao.org/api/${encodeURIComponent(
    meta.helloaoId
  )}/${encodeURIComponent(usfmId)}/${chapter}.json`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`HelloAO Bible API returned ${response.status}.`);
  }

  const payload = (await response.json()) as HelloAoChapterPayload;
  const content = payload?.chapter?.content;
  if (!Array.isArray(content)) {
    throw new Error(`Unexpected HelloAO format for ${book} ${chapter}.`);
  }

  const verses: BibleVerse[] = [];
  for (const item of content) {
    if (
      item.type === "verse" &&
      typeof item.number === "number" &&
      Array.isArray(item.content)
    ) {
      const text = extractVerseText(item.content);
      if (text) {
        verses.push({
          book_id: usfmId,
          book_name: book,
          chapter,
          verse: item.number,
          text,
        });
      }
    }
  }

  if (verses.length === 0) {
    throw new Error(`No verses found for ${book} ${chapter}.`);
  }

  const audioLinks = sanitizeAudioLinks(payload.thisChapterAudioLinks);

  return {
    reference: `${book} ${chapter}`,
    verses,
    text: verses.map((v) => v.text).join(" "),
    translation_id: meta.id,
    translation_name: meta.name,
    ...(audioLinks ? { audioLinks } : {}),
  };
}

async function fetchFromBibleApiFallback(
  book: string,
  chapter: number,
  meta: BibleTranslationMeta
): Promise<{ data: BibleChapterResponse; servedMeta: BibleTranslationMeta }> {
  const singleChapterMax = SINGLE_CHAPTER_VERSE_COUNTS[book];
  const queryRef = singleChapterMax
    ? `${book} 1:1-${singleChapterMax}`
    : `${book} ${chapter}`;

  const url = `https://bible-api.com/${encodeURIComponent(
    queryRef
  )}?translation=${meta.bibleApiFallbackId}`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(
      `Could not load ${book} ${chapter} from Bible API (${response.status}).`
    );
  }

  const data = (await response.json()) as BibleChapterResponse;
  if (!data || !Array.isArray(data.verses) || data.verses.length === 0) {
    throw new Error(`Unexpected response format for ${book} ${chapter}.`);
  }

  const servedMeta = getFallbackTranslationMeta(meta.bibleApiFallbackId);
  const verses = data.verses.map((v) => ({
    ...v,
    text: v.text.replace(/\s+/g, " ").trim(),
  }));

  return {
    data: {
      ...data,
      verses,
      translation_id: servedMeta.id,
      translation_name: servedMeta.name,
    },
    servedMeta,
  };
}

async function fetchFromLicensedApi(
  book: string,
  chapter: number,
  meta: BibleTranslationMeta
): Promise<BibleChapterResponse> {
  const params = new URLSearchParams({
    translation: meta.id,
    book,
    chapter: String(chapter),
  });
  const response = await fetch(`/api/bible/chapter?${params.toString()}`);

  if (!response.ok) {
    let serverMessage: string | null = null;
    try {
      const errPayload = (await response.json()) as { error?: string };
      if (typeof errPayload?.error === "string" && errPayload.error.trim()) {
        serverMessage = errPayload.error.trim();
      }
    } catch {
      // Ignore JSON parse failure
    }
    throw new Error(
      serverMessage ||
        `${meta.shortLabel} is temporarily unavailable right now. Please try again or switch to KJV.`
    );
  }

  const data = (await response.json()) as BibleChapterResponse;
  if (!data || !Array.isArray(data.verses) || data.verses.length === 0) {
    throw new Error(
      `Could not load ${book} ${chapter} in ${meta.shortLabel}. Please try again or switch to KJV.`
    );
  }
  return data;
}

export async function fetchChapter(
  book: string,
  chapter: number,
  translation: BibleTranslationId = DEFAULT_TRANSLATION
): Promise<BibleChapterResponse> {
  const meta = getTranslationMeta(translation);
  const cacheKey = buildChapterCacheKey(meta.id, book, chapter);

  const cached = await getCachedChapter(cacheKey, meta.id);
  if (cached) {
    return cached;
  }

  if (
    typeof navigator !== "undefined" &&
    navigator.onLine === false
  ) {
    throw new Error(
      `You appear to be offline and ${book} ${chapter} (${meta.shortLabel}) hasn't been cached on this device yet.`
    );
  }

  // Licensed translations (ESV, NIV, NASB) route through our server-side proxy
  // and fail gracefully without silently substituting another translation's text.
  if (isLicensedTranslationId(meta.id)) {
    const data = await fetchFromLicensedApi(book, chapter, meta);
    await setCachedChapter(cacheKey, data, meta.id);
    return data;
  }

  let data: BibleChapterResponse;
  let servedCacheKey = cacheKey;
  let servedTranslationId: BibleTranslationId = meta.id;
  try {
    data = await fetchFromHelloAo(book, chapter, meta);
  } catch {
    const fallback = await fetchFromBibleApiFallback(book, chapter, meta);
    data = fallback.data;
    // Cache fallback under the translation actually served (e.g. WEB) so
    // transient HelloAO outages never poison BSB/ASV/NET cache keys.
    servedTranslationId = fallback.servedMeta.id;
    servedCacheKey = buildChapterCacheKey(fallback.servedMeta.id, book, chapter);
  }

  await setCachedChapter(servedCacheKey, data, servedTranslationId);

  return data;
}

/**
 * Quietly pre-fetches a chapter into the persistent offline cache without throwing.
 * Skips ESV to strictly honor Crossway's 500-verse local storage & daily quota limits.
 */
export async function prefetchChapter(
  book: string,
  chapter: number,
  translation: BibleTranslationId = DEFAULT_TRANSLATION
): Promise<void> {
  if (translation === "ESV") {
    return;
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return;
  }
  try {
    await fetchChapter(book, chapter, translation);
  } catch {
    // Best-effort prefetch
  }
}

/**
 * Resolves chapter audio links. Uses the requested translation's HelloAO audio
 * when available, otherwise falls back to BSB open-licensed audio.
 */
export async function fetchChapterAudioLinks(
  book: string,
  chapter: number,
  translation: BibleTranslationId = DEFAULT_TRANSLATION
): Promise<{
  audioLinks: Record<string, string>;
  audioTranslationId: BibleTranslationId;
} | null> {
  const requestedMeta = getTranslationMeta(translation);
  const targetTranslation: BibleTranslationId = requestedMeta.hasAudio
    ? requestedMeta.id
    : "BSB";

  try {
    const chapterData = await fetchChapter(book, chapter, targetTranslation);
    if (
      chapterData.audioLinks &&
      Object.keys(chapterData.audioLinks).length > 0
    ) {
      return {
        audioLinks: chapterData.audioLinks,
        audioTranslationId: targetTranslation,
      };
    }

    // If cached before audioLinks existed, refresh directly from HelloAO
    const fresh = await fetchFromHelloAo(
      book,
      chapter,
      getTranslationMeta(targetTranslation)
    );
    if (fresh.audioLinks && Object.keys(fresh.audioLinks).length > 0) {
      await setCachedChapter(
        buildChapterCacheKey(targetTranslation, book, chapter),
        fresh
      );
      return {
        audioLinks: fresh.audioLinks,
        audioTranslationId: targetTranslation,
      };
    }
  } catch {
    // Graceful fallback when audio is unavailable
  }

  return null;
}
