import { describe, expect, it } from "vitest";
import { cleanVapidKey, normalizeVapidSubject } from "./vapid";

describe("normalizeVapidSubject", () => {
  it("falls back to default when empty or undefined", () => {
    expect(normalizeVapidSubject(undefined)).toBe("mailto:rings@selah.app");
    expect(normalizeVapidSubject("")).toBe("mailto:rings@selah.app");
    expect(normalizeVapidSubject("   ")).toBe("mailto:rings@selah.app");
  });

  it("prepends mailto: for bare emails and strips trailing semicolons", () => {
    expect(normalizeVapidSubject("test@example.com")).toBe(
      "mailto:test@example.com"
    );
    expect(normalizeVapidSubject("test@example.com;")).toBe(
      "mailto:test@example.com"
    );
    expect(normalizeVapidSubject(' "test@example.com;" ')).toBe(
      "mailto:test@example.com"
    );
  });

  it("preserves valid mailto: and https:// subjects", () => {
    expect(normalizeVapidSubject("mailto:test@selah.app")).toBe(
      "mailto:test@selah.app"
    );
    expect(normalizeVapidSubject("mailto:test@selah.app;")).toBe(
      "mailto:test@selah.app"
    );
    expect(normalizeVapidSubject("https://selah.app")).toBe(
      "https://selah.app"
    );
  });

  it("falls back to default for invalid values", () => {
    expect(normalizeVapidSubject("not-a-valid-subject")).toBe(
      "mailto:rings@selah.app"
    );
    expect(normalizeVapidSubject("mailto:bad")).toBe("mailto:rings@selah.app");
  });
});

describe("cleanVapidKey", () => {
  it("trims quotes, whitespace, semicolons, and trailing base64 padding", () => {
    expect(cleanVapidKey(' "abc123=="; ')).toBe("abc123");
    expect(cleanVapidKey(undefined)).toBe("");
  });
});
