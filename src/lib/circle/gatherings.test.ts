import { describe, expect, it } from "vitest";
import {
  buildGatheringIcs,
  buildGatheringIcsFilename,
  computeNextOccurrenceIso,
  escapeIcsText,
  formatIcsUtcDate,
  isGatheringPast,
  normalizeMeetingUrl,
} from "./gatherings";

describe("circle gatherings helpers", () => {
  it("escapes RFC 5545 special characters and newlines", () => {
    expect(escapeIcsText("Study, Prayer; & Fellowship\\All\nBring Bibles")).toBe(
      "Study\\, Prayer\\; & Fellowship\\\\All\\nBring Bibles"
    );
  });

  it("formats UTC dates in iCalendar format", () => {
    expect(formatIcsUtcDate(new Date("2026-12-12T02:30:00.000Z"))).toBe(
      "20261212T023000Z"
    );
  });

  it("normalizes safe meeting URLs and rejects unsafe schemes", () => {
    expect(normalizeMeetingUrl("https://meet.google.com/abc-defg-hij")).toBe(
      "https://meet.google.com/abc-defg-hij"
    );
    expect(normalizeMeetingUrl("zoom.us/j/123456")).toBe(
      "https://zoom.us/j/123456"
    );
    expect(normalizeMeetingUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeMeetingUrl("   ")).toBeNull();
  });

  it("builds a valid RFC 5545 .ics string with CRLF and optional recurrence", () => {
    const ics = buildGatheringIcs({
      id: "g-123",
      title: "Weekly Study, Romans",
      startsAt: "2026-12-12T02:00:00.000Z",
      durationMinutes: 90,
      location: "Aaron's Living Room",
      meetingUrl: "https://meet.google.com/abc-defg-hij",
      notes: "Read Romans 8 beforehand.\nBring snacks!",
      recurrence: "weekly",
      circleName: "Friday Crew",
      dtStamp: new Date("2026-12-10T12:00:00.000Z"),
    });

    expect(ics.includes("\r\n")).toBe(true);
    expect(ics).toContain("BEGIN:VCALENDAR\r\n");
    expect(ics).toContain("UID:gathering-g-123@selah.app\r\n");
    expect(ics).toContain("DTSTAMP:20261210T120000Z\r\n");
    expect(ics).toContain("DTSTART:20261212T020000Z\r\n");
    expect(ics).toContain("DTEND:20261212T033000Z\r\n");
    expect(ics).toContain("SUMMARY:Weekly Study\\, Romans (Friday Crew)\r\n");
    expect(ics).toContain("LOCATION:Aaron's Living Room\r\n");
    expect(ics).toContain("URL:https://meet.google.com/abc-defg-hij\r\n");
    expect(ics).toContain("RRULE:FREQ=WEEKLY\r\n");
    expect(ics).toContain("DESCRIPTION:Read Romans 8 beforehand.\\nBring snacks!");
    expect(ics).toContain("END:VCALENDAR\r\n");
  });

  it("emits INTERVAL=2 for biweekly recurrence and omits RRULE for one-time", () => {
    const biweekly = buildGatheringIcs({
      id: "g-2",
      title: "Biweekly Dinner",
      startsAt: "2026-12-12T02:00:00.000Z",
      durationMinutes: 60,
      recurrence: "biweekly",
    });
    expect(biweekly).toContain("RRULE:FREQ=WEEKLY;INTERVAL=2\r\n");

    const oneTime = buildGatheringIcs({
      id: "g-3",
      title: "Christmas Eve",
      startsAt: "2026-12-25T02:00:00.000Z",
      durationMinutes: 60,
      recurrence: "none",
    });
    expect(oneTime).not.toContain("RRULE:");
  });

  it("sanitizes .ics filenames cleanly using local date", () => {
    const d = new Date(2026, 11, 12, 19, 0, 0);
    expect(
      buildGatheringIcsFilename("Friday Night Study!", d.toISOString())
    ).toBe("friday-night-study-2026-12-12.ics");
  });

  it("preserves local wall-clock hour across DST transitions in computeNextOccurrenceIso", () => {
    const beforeSpringDst = new Date(2026, 2, 6, 19, 0, 0); // Mar 6, 2026 7:00 PM local
    const nextIso = computeNextOccurrenceIso(
      beforeSpringDst.toISOString(),
      "weekly",
      beforeSpringDst.getTime()
    );
    const nextDate = new Date(nextIso);
    expect(nextDate.getFullYear()).toBe(2026);
    expect(nextDate.getMonth()).toBe(2);
    expect(nextDate.getDate()).toBe(13);
    expect(nextDate.getHours()).toBe(19);
    expect(nextDate.getMinutes()).toBe(0);
  });

  it("detects past gatherings and computes next occurrence", () => {
    const startsAt = "2026-12-05T02:00:00.000Z";
    const duringMs = new Date("2026-12-05T02:30:00.000Z").getTime();
    const afterMs = new Date("2026-12-05T03:05:00.000Z").getTime();

    expect(isGatheringPast(startsAt, 60, duringMs)).toBe(false);
    expect(isGatheringPast(startsAt, 60, afterMs)).toBe(true);

    const nowMs = new Date("2026-12-10T15:00:00.000Z").getTime();
    expect(computeNextOccurrenceIso(startsAt, "weekly", nowMs)).toBe(
      "2026-12-12T02:00:00.000Z"
    );
    expect(computeNextOccurrenceIso(startsAt, "biweekly", nowMs)).toBe(
      "2026-12-19T02:00:00.000Z"
    );
  });
});
