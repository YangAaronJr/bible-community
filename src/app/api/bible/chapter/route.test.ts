import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "./route";

describe("GET /api/bible/chapter", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env.ESV_API_KEY = "test-esv-key";
    process.env.YVP_APP_KEY = "test-yvp-key";
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("rejects unsupported translation or invalid book/chapter with 400", async () => {
    const badTranslation = await GET(
      new NextRequest(
        "http://localhost:3000/api/bible/chapter?translation=BSB&book=John&chapter=3"
      )
    );
    expect(badTranslation.status).toBe(400);

    const badChapter = await GET(
      new NextRequest(
        "http://localhost:3000/api/bible/chapter?translation=ESV&book=Jude&chapter=5"
      )
    );
    expect(badChapter.status).toBe(400);
  });

  it("returns 503 when ESV_API_KEY is missing", async () => {
    delete process.env.ESV_API_KEY;
    const res = await GET(
      new NextRequest(
        "http://localhost:3000/api/bible/chapter?translation=ESV&book=Jude&chapter=1"
      )
    );
    expect(res.status).toBe(503);
  });

  it("fetches and normalizes ESV chapters with no-store cache policy", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          passages: ["[1] Jude, a servant of Jesus Christ. [2] May mercy be yours."],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const res = await GET(
      new NextRequest(
        "http://localhost:3000/api/bible/chapter?translation=ESV&book=Jude&chapter=1"
      )
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const json = await res.json();
    expect(json.translation_id).toBe("ESV");
    expect(json.verses).toHaveLength(2);
    expect(json.verses[0].text).toBe("Jude, a servant of Jesus Christ.");
  });

  it("fetches and normalizes YouVersion NIV chapters", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          content:
            '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>In the beginning God created the heavens and the earth.</div></div>',
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const res = await GET(
      new NextRequest(
        "http://localhost:3000/api/bible/chapter?translation=NIV&book=Genesis&chapter=1"
      )
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.translation_id).toBe("NIV");
    expect(json.verses).toEqual([
      {
        book_id: "GEN",
        book_name: "Genesis",
        chapter: 1,
        verse: 1,
        text: "In the beginning God created the heavens and the earth.",
      },
    ]);
  });

  it("returns 429 gracefully when upstream rate-limits", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("Too Many Requests", { status: 429 })
    );

    const res = await GET(
      new NextRequest(
        "http://localhost:3000/api/bible/chapter?translation=NIV&book=John&chapter=3"
      )
    );
    expect(res.status).toBe(429);
  });
});
