import { describe, expect, it } from "vitest";
import { formatRelativeAgo } from "./relative-time";

describe("formatRelativeAgo", () => {
  const baseNow = Date.parse("2026-12-10T12:00:00.000Z");

  it("formats sub-minute, minute, hour, and day differences", () => {
    expect(formatRelativeAgo("2026-12-10T11:59:45.000Z", baseNow)).toBe(
      "just now"
    );
    expect(formatRelativeAgo("2026-12-10T11:45:00.000Z", baseNow)).toBe(
      "15m ago"
    );
    expect(formatRelativeAgo("2026-12-10T09:00:00.000Z", baseNow)).toBe(
      "3h ago"
    );
    expect(formatRelativeAgo("2026-12-08T12:00:00.000Z", baseNow)).toBe(
      "2d ago"
    );
  });

  it("returns empty string for invalid timestamps", () => {
    expect(formatRelativeAgo("not-a-date", baseNow)).toBe("");
  });
});
