import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BibleChapterResponse } from "./bible-api";
import {
  _resetChapterCacheDbForTests,
  buildChapterCacheKey,
  clearOfflineChapterCache,
  getCachedChapter,
  getOfflineCacheStats,
  setCachedChapter,
} from "./chapter-cache";

function makeSampleChapter(
  translationId: string = "BSB"
): BibleChapterResponse {
  return {
    reference: "John 3",
    verses: [
      {
        book_id: "JHN",
        book_name: "John",
        chapter: 3,
        verse: 16,
        text: "For God so loved the world.",
      },
    ],
    text: "For God so loved the world.",
    translation_id: translationId,
    translation_name: "Berean Standard Bible",
  };
}

function createMockIndexedDb() {
  const store = new Map<string, unknown>();

  const objectStore = {
    get: vi.fn((key: string) => {
      const req: { result?: unknown; onsuccess?: () => void; onerror?: () => void } = {};
      queueMicrotask(() => {
        req.result = store.get(key);
        req.onsuccess?.();
      });
      return req;
    }),
    put: vi.fn((record: { key: string }) => {
      store.set(record.key, record);
    }),
    count: vi.fn(() => {
      const req: { result?: number; onsuccess?: () => void; onerror?: () => void } = {};
      queueMicrotask(() => {
        req.result = store.size;
        req.onsuccess?.();
      });
      return req;
    }),
    clear: vi.fn(() => {
      store.clear();
    }),
  };

  const db = {
    objectStoreNames: { contains: () => true },
    createObjectStore: vi.fn(),
    transaction: vi.fn(() => {
      const tx: {
        objectStore: () => typeof objectStore;
        oncomplete?: () => void;
        onerror?: () => void;
        onabort?: () => void;
      } = {
        objectStore: () => objectStore,
      };
      queueMicrotask(() => {
        tx.oncomplete?.();
      });
      return tx;
    }),
  };

  const idb = {
    open: vi.fn(() => {
      const req: {
        result?: typeof db;
        onupgradeneeded?: () => void;
        onsuccess?: () => void;
        onerror?: () => void;
      } = {};
      queueMicrotask(() => {
        req.result = db;
        req.onsuccess?.();
      });
      return req;
    }),
  };

  return { idb, store };
}

describe("chapter-cache", () => {
  beforeEach(() => {
    _resetChapterCacheDbForTests();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    _resetChapterCacheDbForTests();
  });

  it("persists chapters in IndexedDB and reads them back after memory cache is cleared", async () => {
    const { idb, store } = createMockIndexedDb();
    vi.stubGlobal("indexedDB", idb);
    vi.stubGlobal("window", {});

    const key = buildChapterCacheKey("BSB", "John", 3);
    const chapter = makeSampleChapter("BSB");

    await setCachedChapter(key, chapter);
    expect(store.has(key)).toBe(true);

    // Simulate a fresh page reload (empty memory cache)
    _resetChapterCacheDbForTests();

    const loaded = await getCachedChapter(key, "BSB");
    expect(loaded).toEqual(chapter);

    const stats = await getOfflineCacheStats();
    expect(stats).toEqual({ chapterCount: 1, persistent: true });
  });

  it("rejects mismatched translation_id entries from IndexedDB", async () => {
    const { idb } = createMockIndexedDb();
    vi.stubGlobal("indexedDB", idb);
    vi.stubGlobal("window", {});

    const key = buildChapterCacheKey("BSB", "John", 3);
    await setCachedChapter(key, makeSampleChapter("WEB"));

    _resetChapterCacheDbForTests();
    const loaded = await getCachedChapter(key, "BSB");
    expect(loaded).toBeNull();
  });

  it("clears memory, sessionStorage, and IndexedDB on clearOfflineChapterCache", async () => {
    const { idb, store } = createMockIndexedDb();
    const sessionMap = new Map<string, string>([
      ["bible_v3_bsb_john_3", JSON.stringify(makeSampleChapter("BSB"))],
      ["unrelated_key", "keep-me"],
    ]);
    const sessionMock = {
      getItem: (k: string) => sessionMap.get(k) ?? null,
      setItem: (k: string, v: string) => sessionMap.set(k, v),
      removeItem: (k: string) => sessionMap.delete(k),
      key: (i: number) => Array.from(sessionMap.keys())[i] ?? null,
      get length() {
        return sessionMap.size;
      },
    };

    vi.stubGlobal("indexedDB", idb);
    vi.stubGlobal("window", {});
    vi.stubGlobal("sessionStorage", sessionMock);

    const key = buildChapterCacheKey("BSB", "John", 3);
    await setCachedChapter(key, makeSampleChapter("BSB"));
    expect(store.size).toBe(1);

    await clearOfflineChapterCache();

    expect(store.size).toBe(0);
    expect(sessionMap.has("bible_v3_bsb_john_3")).toBe(false);
    expect(sessionMap.get("unrelated_key")).toBe("keep-me");
  });

  it("falls back gracefully when indexedDB.open is blocked", async () => {
    const blockedIdb = {
      open: vi.fn(() => {
        const req: { onblocked?: () => void } = {};
        queueMicrotask(() => {
          req.onblocked?.();
        });
        return req;
      }),
    };
    vi.stubGlobal("indexedDB", blockedIdb);
    vi.stubGlobal("window", {});

    const key = buildChapterCacheKey("BSB", "John", 3);
    const loaded = await getCachedChapter(key, "BSB");
    expect(loaded).toBeNull();
  });
});
