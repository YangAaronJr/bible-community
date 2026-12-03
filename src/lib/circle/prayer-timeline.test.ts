import { describe, expect, it } from "vitest";
import {
  computePrayerExpiresAt,
  formatPrayerWindowLabel,
  isPrayerExpired,
  partitionPrayers,
} from "./prayer-timeline";

describe("computePrayerExpiresAt", () => {
  const now = new Date("2026-12-01T12:00:00.000Z");

  it("returns null for ongoing", () => {
    expect(computePrayerExpiresAt("ongoing", undefined, now)).toBeNull();
  });

  it("adds 7, 14, and 30 days for presets", () => {
    expect(computePrayerExpiresAt("7d", undefined, now)).toBe(
      "2026-12-08T12:00:00.000Z"
    );
    expect(computePrayerExpiresAt("14d", undefined, now)).toBe(
      "2026-12-15T12:00:00.000Z"
    );
    expect(computePrayerExpiresAt("30d", undefined, now)).toBe(
      "2026-12-31T12:00:00.000Z"
    );
  });

  it("returns end-of-day ISO for valid custom YYYY-MM-DD and null for invalid", () => {
    const res = computePrayerExpiresAt("custom", "2026-12-20", now);
    expect(res).not.toBeNull();
    expect(new Date(res!).getFullYear()).toBe(2026);
    expect(computePrayerExpiresAt("custom", "", now)).toBeNull();
    expect(computePrayerExpiresAt("custom", "not-a-date", now)).toBeNull();
  });
});

describe("isPrayerExpired & partitionPrayers", () => {
  const now = new Date("2026-12-10T12:00:00.000Z");

  it("marks unanswered prayers past expires_at as expired", () => {
    expect(isPrayerExpired("2026-12-09T00:00:00.000Z", false, now)).toBe(true);
    expect(isPrayerExpired("2026-12-12T00:00:00.000Z", false, now)).toBe(false);
    expect(isPrayerExpired("2026-12-09T00:00:00.000Z", true, now)).toBe(false);
    expect(isPrayerExpired(null, false, now)).toBe(false);
  });

  it("partitions active vs past (answered or concluded)", () => {
    const items = [
      { id: "1", is_answered: false, expires_at: null },
      { id: "2", is_answered: false, expires_at: "2026-12-15T00:00:00.000Z" },
      { id: "3", is_answered: false, expires_at: "2026-12-05T00:00:00.000Z" },
      { id: "4", is_answered: true, expires_at: null },
    ];
    const { active, past } = partitionPrayers(items, now);
    expect(active.map((i) => i.id)).toEqual(["1", "2"]);
    expect(past.map((i) => i.id)).toEqual(["3", "4"]);
  });

  it("formats open window labels", () => {
    expect(formatPrayerWindowLabel(null, false, now)).toBeNull();
    expect(
      formatPrayerWindowLabel("2026-12-09T00:00:00.000Z", false, now)
    ).toBe("Concluded");
    expect(
      formatPrayerWindowLabel("2026-12-16T12:00:00.000Z", false, now)
    ).toBe("Open until Dec 16");
  });
});
