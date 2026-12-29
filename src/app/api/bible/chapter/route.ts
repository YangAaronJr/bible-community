import { NextRequest, NextResponse } from "next/server";
import { BOOK_TO_USFM, type BibleChapterResponse } from "@/lib/bible/bible-api";
import {
  LICENSED_TRANSLATIONS,
  isLicensedTranslationId,
  parseEsvPassageText,
  parseYouVersionHtml,
} from "@/lib/bible/licensed-providers";
import { BIBLE_BOOKS } from "@/lib/plans/reading-plans";

const UPSTREAM_TIMEOUT_MS = 10_000;

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const translationParam = searchParams.get("translation")?.trim() || "";
  const bookParam = searchParams.get("book")?.trim() || "";
  const chapterParam = Number(searchParams.get("chapter"));

  if (!isLicensedTranslationId(translationParam)) {
    return NextResponse.json(
      { error: "Unsupported licensed translation." },
      { status: 400 }
    );
  }

  const bookMeta = BIBLE_BOOKS.find((b) => b.name === bookParam);
  const usfm = bookMeta ? BOOK_TO_USFM[bookMeta.name] : null;
  if (
    !bookMeta ||
    !usfm ||
    !Number.isInteger(chapterParam) ||
    chapterParam < 1 ||
    chapterParam > bookMeta.chapters
  ) {
    return NextResponse.json(
      { error: "Invalid book or chapter." },
      { status: 400 }
    );
  }

  const config = LICENSED_TRANSLATIONS[translationParam];

  try {
    if (config.provider === "esv") {
      const apiKey = process.env.ESV_API_KEY?.trim();
      if (!apiKey) {
        return NextResponse.json(
          { error: "ESV is not configured on this server." },
          { status: 503 }
        );
      }

      const query = `${bookMeta.name} ${chapterParam}`;
      const params = new URLSearchParams({
        q: query,
        "include-passage-references": "false",
        "include-verse-numbers": "true",
        "include-first-verse-numbers": "true",
        "include-footnotes": "false",
        "include-footnote-body": "false",
        "include-headings": "false",
        "include-short-copyright": "false",
        "include-selahs": "true",
      });

      const upstream = await fetch(
        `https://api.esv.org/v3/passage/text/?${params.toString()}`,
        {
          headers: { Authorization: `Token ${apiKey}` },
          signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
        }
      );

      if (upstream.status === 429) {
        return NextResponse.json(
          { error: "ESV is temporarily busy. Please try again in a moment." },
          { status: 429 }
        );
      }

      if (!upstream.ok) {
        return NextResponse.json(
          { error: `Could not load ${bookMeta.name} ${chapterParam} in ESV.` },
          { status: 502 }
        );
      }

      const payload = (await upstream.json()) as { passages?: string[] };
      const rawText = Array.isArray(payload.passages)
        ? payload.passages.join("\n")
        : "";
      const verses = parseEsvPassageText(
        rawText,
        bookMeta.name,
        chapterParam,
        usfm
      );

      if (verses.length === 0) {
        return NextResponse.json(
          { error: `No verses returned for ${bookMeta.name} ${chapterParam} (ESV).` },
          { status: 502 }
        );
      }

      const responseBody: BibleChapterResponse = {
        reference: `${bookMeta.name} ${chapterParam}`,
        verses,
        text: verses.map((v) => v.text).join(" "),
        translation_id: config.id,
        translation_name: config.name,
      };

      // Crossway restricts persistent local storage (>500 verses) — disallow browser disk caching
      return NextResponse.json(responseBody, {
        headers: {
          "Cache-Control": "no-store",
        },
      });
    }

    // YouVersion Platform (NIV, NASB2020, NASB1995)
    const yvpKey = process.env.YVP_APP_KEY?.trim();
    if (!yvpKey || !config.youversionBibleId) {
      return NextResponse.json(
        { error: `${config.id} is not configured on this server.` },
        { status: 503 }
      );
    }

    const passageRef = `${usfm}.${chapterParam}`;
    const upstream = await fetch(
      `https://api.youversion.com/v1/bibles/${config.youversionBibleId}/passages/${encodeURIComponent(passageRef)}?format=html`,
      {
        headers: { "X-YVP-App-Key": yvpKey },
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      }
    );

    if (upstream.status === 429) {
      return NextResponse.json(
        {
          error: `${config.id} is temporarily busy. Please try again in a moment.`,
        },
        { status: 429 }
      );
    }

    if (!upstream.ok) {
      return NextResponse.json(
        {
          error: `Could not load ${bookMeta.name} ${chapterParam} in ${config.name}.`,
        },
        { status: 502 }
      );
    }

    const payload = (await upstream.json()) as { content?: string };
    const verses = parseYouVersionHtml(
      payload.content ?? "",
      bookMeta.name,
      chapterParam,
      usfm
    );

    if (verses.length === 0) {
      return NextResponse.json(
        {
          error: `No verses returned for ${bookMeta.name} ${chapterParam} (${config.id}).`,
        },
        { status: 502 }
      );
    }

    const responseBody: BibleChapterResponse = {
      reference: `${bookMeta.name} ${chapterParam}`,
      verses,
      text: verses.map((v) => v.text).join(" "),
      translation_id: config.id,
      translation_name: config.name,
    };

    return NextResponse.json(responseBody, {
      headers: {
        "Cache-Control": "public, max-age=86400, s-maxage=86400",
      },
    });
  } catch {
    return NextResponse.json(
      {
        error: `Could not reach the ${config.name} service right now.`,
      },
      { status: 502 }
    );
  }
}
