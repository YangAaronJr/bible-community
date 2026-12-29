import { describe, expect, it } from "vitest";
import {
  decodeHtmlEntities,
  isLicensedTranslationId,
  parseEsvPassageText,
  parseYouVersionHtml,
} from "./licensed-providers";

describe("licensed-providers", () => {
  it("recognizes licensed translation IDs", () => {
    expect(isLicensedTranslationId("ESV")).toBe(true);
    expect(isLicensedTranslationId("NIV")).toBe(true);
    expect(isLicensedTranslationId("NASB2020")).toBe(true);
    expect(isLicensedTranslationId("NASB1995")).toBe(true);
    expect(isLicensedTranslationId("BSB")).toBe(false);
    expect(isLicensedTranslationId(null)).toBe(false);
  });

  it("decodes common HTML entities", () => {
    expect(
      decodeHtmlEntities("God&rsquo;s &ldquo;grace&rdquo; &amp; peace&#39;s")
    ).toBe("God\u2019s \u201Cgrace\u201D & peace's");
  });

  it("parses Crossway ESV passage text into normalized verses", () => {
    const raw = `
      [1] In the beginning, God created the heavens and the earth.
      [2] The earth was without form and void,
      and darkness was over the face of the deep. (ESV)
    `;
    const verses = parseEsvPassageText(raw, "Genesis", 1, "GEN");
    expect(verses).toEqual([
      {
        book_id: "GEN",
        book_name: "Genesis",
        chapter: 1,
        verse: 1,
        text: "In the beginning, God created the heavens and the earth.",
      },
      {
        book_id: "GEN",
        book_name: "Genesis",
        chapter: 1,
        verse: 2,
        text: "The earth was without form and void, and darkness was over the face of the deep.",
      },
    ]);
  });

  it("parses YouVersion HTML into normalized verses, stripping headings and footnotes", () => {
    const html = `
      <div>
        <div class="s1">Greeting</div>
        <div class="p">
          <span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>Jude, a servant of Jesus Christ,
        </div>
        <div class="p">To those who have been called:<span class="yv-n f"><span class="fr">1:1</span> <span class="ft">Or loved by God</span></span></div>
        <div class="p">
          <span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>Mercy, peace &amp; love be yours.
        </div>
      </div>
    `;
    const verses = parseYouVersionHtml(html, "Jude", 1, "JUD");
    expect(verses).toEqual([
      {
        book_id: "JUD",
        book_name: "Jude",
        chapter: 1,
        verse: 1,
        text: "Jude, a servant of Jesus Christ, To those who have been called:",
      },
      {
        book_id: "JUD",
        book_name: "Jude",
        chapter: 1,
        verse: 2,
        text: "Mercy, peace & love be yours.",
      },
    ]);
  });
});
