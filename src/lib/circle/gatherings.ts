export type GatheringRecurrence = "none" | "weekly" | "biweekly";
export type GatheringRsvpStatus = "going" | "maybe" | "cant_make_it";

export interface CircleGathering {
  id: string;
  circle_id: string;
  created_by: string;
  title: string;
  starts_at: string;
  duration_minutes: number;
  location: string | null;
  meeting_url: string | null;
  notes: string | null;
  recurrence: GatheringRecurrence;
  passage_book?: string | null;
  passage_chapter?: number | null;
  linked_doc_id?: string | null;
  created_at: string;
  updated_at: string;
}

export function formatGatheringPassageLabel(
  book: string | null | undefined,
  chapter: number | null | undefined
): string | null {
  if (!book || !book.trim()) return null;
  if (typeof chapter === "number" && chapter >= 1) {
    return `${book.trim()} ${chapter}`;
  }
  return book.trim();
}

export interface CircleGatheringRsvp {
  gathering_id: string;
  user_id: string;
  status: GatheringRsvpStatus;
  updated_at: string;
}

export interface GatheringIcsInput {
  id: string;
  title: string;
  startsAt: string;
  durationMinutes: number;
  location?: string | null;
  meetingUrl?: string | null;
  notes?: string | null;
  recurrence?: GatheringRecurrence;
  circleName?: string | null;
  dtStamp?: Date;
}

const MS_PER_MINUTE = 60 * 1000;

/**
 * Escapes text values per RFC 5545 Section 3.3.11.
 */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

/**
 * Formats a Date into UTC iCalendar timestamp format: YYYYMMDDTHHMMSSZ.
 */
export function formatIcsUtcDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getUTCFullYear()}` +
    `${pad(date.getUTCMonth() + 1)}` +
    `${pad(date.getUTCDate())}T` +
    `${pad(date.getUTCHours())}` +
    `${pad(date.getUTCMinutes())}` +
    `${pad(date.getUTCSeconds())}Z`
  );
}

/**
 * Safely normalizes an optional video/meeting URL.
 * Returns null for empty strings or non-http(s) protocols (e.g. javascript:).
 */
export function normalizeMeetingUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : trimmed.includes(".") && !trimmed.includes(" ") && !trimmed.includes(":")
      ? `https://${trimmed}`
      : trimmed;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Builds an RFC 5545 .ics calendar payload for a Circle gathering.
 */
export function buildGatheringIcs(input: GatheringIcsInput): string {
  const start = new Date(input.startsAt);
  if (Number.isNaN(start.getTime())) {
    throw new Error("Invalid gathering start date");
  }

  const duration = Math.max(15, Math.min(720, Math.round(input.durationMinutes || 60)));
  const end = new Date(start.getTime() + duration * MS_PER_MINUTE);
  const stamp = input.dtStamp ?? new Date();

  const summary = input.circleName
    ? `${input.title.trim()} (${input.circleName.trim()})`
    : input.title.trim();

  const safeUrl = normalizeMeetingUrl(input.meetingUrl);
  const locationText = input.location?.trim() || safeUrl || "";

  const descriptionParts: string[] = [];
  if (input.notes?.trim()) {
    descriptionParts.push(input.notes.trim());
  }
  if (safeUrl) {
    descriptionParts.push(`Join link: ${safeUrl}`);
  }
  if (input.circleName?.trim()) {
    descriptionParts.push(`Circle: ${input.circleName.trim()} (Selah)`);
  }

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Selah//Bible Community Gatherings//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:gathering-${input.id}@selah.app`,
    `DTSTAMP:${formatIcsUtcDate(stamp)}`,
    `DTSTART:${formatIcsUtcDate(start)}`,
    `DTEND:${formatIcsUtcDate(end)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
  ];

  if (locationText) {
    lines.push(`LOCATION:${escapeIcsText(locationText)}`);
  }
  if (safeUrl) {
    lines.push(`URL:${safeUrl}`);
  }
  if (descriptionParts.length > 0) {
    lines.push(`DESCRIPTION:${escapeIcsText(descriptionParts.join("\n\n"))}`);
  }

  if (input.recurrence === "weekly") {
    lines.push("RRULE:FREQ=WEEKLY");
  } else if (input.recurrence === "biweekly") {
    lines.push("RRULE:FREQ=WEEKLY;INTERVAL=2");
  }

  lines.push("END:VEVENT", "END:VCALENDAR", "");

  return lines.join("\r\n");
}

/**
 * Generates a clean download filename for a gathering .ics file.
 */
export function buildGatheringIcsFilename(title: string, startsAt: string): string {
  const slug =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "circle-gathering";

  const d = new Date(startsAt);
  if (Number.isNaN(d.getTime())) {
    return `${slug}.ics`;
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  const datePart = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return `${slug}-${datePart}.ics`;
}

/**
 * Triggers a browser download of the gathering .ics file.
 */
export function downloadGatheringIcs(input: GatheringIcsInput): void {
  const content = buildGatheringIcs(input);
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = buildGatheringIcsFilename(input.title, input.startsAt);
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Returns true if the gathering has already ended.
 */
export function isGatheringPast(
  startsAt: string,
  durationMinutes: number,
  nowMs: number = Date.now()
): boolean {
  const startMs = new Date(startsAt).getTime();
  if (Number.isNaN(startMs)) return false;
  const endMs = startMs + Math.max(15, durationMinutes || 60) * MS_PER_MINUTE;
  return endMs < nowMs;
}

/**
 * Computes the next occurrence ISO timestamp for "Schedule next" (+7d or +14d).
 */
export function computeNextOccurrenceIso(
  startsAt: string,
  recurrence: GatheringRecurrence,
  nowMs: number = Date.now()
): string {
  const stepDays = recurrence === "biweekly" ? 14 : 7;
  const start = new Date(startsAt);
  if (Number.isNaN(start.getTime())) {
    const fallback = new Date(nowMs);
    fallback.setDate(fallback.getDate() + stepDays);
    return fallback.toISOString();
  }
  const next = new Date(start.getTime());
  next.setDate(next.getDate() + stepDays);
  while (next.getTime() <= nowMs) {
    next.setDate(next.getDate() + stepDays);
  }
  return next.toISOString();
}

/**
 * Converts an ISO timestamp to a local YYYY-MM-DDTHH:mm value for <input type="datetime-local">.
 */
export function toDatetimeLocalValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}`
  );
}

/**
 * Formats a gathering's date and time range cleanly in the user's locale.
 */
export function formatGatheringDateTime(
  startsAt: string,
  durationMinutes: number
): string {
  const start = new Date(startsAt);
  if (Number.isNaN(start.getTime())) return "";
  const end = new Date(start.getTime() + Math.max(15, durationMinutes || 60) * MS_PER_MINUTE);

  const datePart = start.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const startTime = start.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
  const endTime = end.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });

  return `${datePart} · ${startTime} – ${endTime}`;
}

export function formatRecurrenceLabel(recurrence: GatheringRecurrence): string | null {
  if (recurrence === "weekly") return "Weekly";
  if (recurrence === "biweekly") return "Every 2 weeks";
  return null;
}
