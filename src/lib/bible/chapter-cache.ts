import type { BibleChapterResponse, BibleTranslationId } from "./bible-api";

const DB_NAME = "selah_scripture_cache";
const DB_VERSION = 1;
const STORE_NAME = "chapters";
const CACHE_KEY_PREFIX = "bible_v3_";
const IDB_OPEN_TIMEOUT_MS = 1500;

interface StoredChapterRecord {
  key: string;
  data: BibleChapterResponse;
  cachedAt: number;
}

const memoryCache = new Map<string, BibleChapterResponse>();
let dbPromise: Promise<IDBDatabase | null> | null = null;

function isValidCachedChapter(
  parsed: unknown,
  expectedTranslationId: BibleTranslationId
): parsed is BibleChapterResponse {
  if (!parsed || typeof parsed !== "object") return false;
  const candidate = parsed as Partial<BibleChapterResponse>;
  const matchesTranslation =
    !candidate.translation_id ||
    candidate.translation_id.toUpperCase() === expectedTranslationId;
  return (
    matchesTranslation &&
    Array.isArray(candidate.verses) &&
    candidate.verses.length > 0
  );
}

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    let settled = false;
    const finish = (db: IDBDatabase | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (!db) dbPromise = null;
      resolve(db);
    };

    const timer = setTimeout(() => finish(null), IDB_OPEN_TIMEOUT_MS);

    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "key" });
        }
      };
      request.onsuccess = () => finish(request.result);
      request.onerror = () => finish(null);
      request.onblocked = () => finish(null);
    } catch {
      finish(null);
    }
  });

  return dbPromise;
}

async function readFromIndexedDb(
  key: string
): Promise<BibleChapterResponse | null> {
  const db = await openCacheDb();
  if (!db) return null;

  return new Promise<BibleChapterResponse | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const rec = req.result as StoredChapterRecord | undefined;
        resolve(rec?.data ?? null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeToIndexedDb(
  key: string,
  data: BibleChapterResponse
): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const record: StoredChapterRecord = {
        key,
        data,
        cachedAt: Date.now(),
      };
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function buildChapterCacheKey(
  translationId: BibleTranslationId,
  book: string,
  chapter: number
): string {
  return `${CACHE_KEY_PREFIX}${translationId.toLowerCase()}_${book.toLowerCase()}_${chapter}`;
}

export async function getCachedChapter(
  cacheKey: string,
  expectedTranslationId: BibleTranslationId
): Promise<BibleChapterResponse | null> {
  const inMemory = memoryCache.get(cacheKey);
  if (inMemory && isValidCachedChapter(inMemory, expectedTranslationId)) {
    return inMemory;
  }

  // 1. Check persistent IndexedDB cache first
  const fromIdb = await readFromIndexedDb(cacheKey);
  if (fromIdb && isValidCachedChapter(fromIdb, expectedTranslationId)) {
    memoryCache.set(cacheKey, fromIdb);
    return fromIdb;
  }

  // 2. Fall back to sessionStorage (SSR-safe & covers private browsing)
  if (typeof window !== "undefined" && typeof sessionStorage !== "undefined") {
    try {
      const raw = sessionStorage.getItem(cacheKey);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (isValidCachedChapter(parsed, expectedTranslationId)) {
          memoryCache.set(cacheKey, parsed);
          // Opportunistically warm IndexedDB for future offline sessions
          void writeToIndexedDb(cacheKey, parsed);
          return parsed;
        }
      }
    } catch {
      // Ignore storage or JSON errors
    }
  }

  return null;
}

export async function setCachedChapter(
  cacheKey: string,
  data: BibleChapterResponse
): Promise<void> {
  memoryCache.set(cacheKey, data);

  if (typeof window !== "undefined" && typeof sessionStorage !== "undefined") {
    try {
      sessionStorage.setItem(cacheKey, JSON.stringify(data));
    } catch {
      // Ignore quota errors
    }
  }

  await writeToIndexedDb(cacheKey, data);
}

export function clearMemoryChapterCache(): void {
  memoryCache.clear();
}

export async function getOfflineCacheStats(): Promise<{
  chapterCount: number;
  persistent: boolean;
}> {
  const db = await openCacheDb();
  if (!db) {
    return { chapterCount: memoryCache.size, persistent: false };
  }

  const count = await new Promise<number>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.count();
      req.onsuccess = () => resolve(typeof req.result === "number" ? req.result : 0);
      req.onerror = () => resolve(memoryCache.size);
    } catch {
      resolve(memoryCache.size);
    }
  });

  return { chapterCount: count, persistent: true };
}

export async function clearOfflineChapterCache(): Promise<void> {
  memoryCache.clear();

  if (typeof window !== "undefined" && typeof sessionStorage !== "undefined") {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i);
        if (k && k.startsWith(CACHE_KEY_PREFIX)) {
          keysToRemove.push(k);
        }
      }
      for (const k of keysToRemove) {
        sessionStorage.removeItem(k);
      }
    } catch {
      // Ignore storage errors
    }
  }

  const db = await openCacheDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

/** Test-only helper to reset cached IDB handle when globals are re-stubbed. */
export function _resetChapterCacheDbForTests(): void {
  dbPromise = null;
  memoryCache.clear();
}
