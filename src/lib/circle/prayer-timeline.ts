export type PrayerDurationPreset = "ongoing" | "7d" | "14d" | "30d" | "custom";

const PRESET_DAYS: Record<Exclude<PrayerDurationPreset, "ongoing" | "custom">, number> = {
  "7d": 7,
  "14d": 14,
  "30d": 30,
};

/**
 * Computes an ISO `expires_at` timestamp from a duration preset or YYYY-MM-DD custom date.
 */
export function computePrayerExpiresAt(
  preset: PrayerDurationPreset,
  customDate?: string,
  now: Date = new Date()
): string | null {
  if (preset === "ongoing") return null;

  if (preset === "custom") {
    if (!customDate) return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(customDate.trim());
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    const endOfDay = new Date(year, month, day, 23, 59, 59, 999);
    if (Number.isNaN(endOfDay.getTime())) return null;
    return endOfDay.toISOString();
  }

  const days = PRESET_DAYS[preset];
  const target = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  return target.toISOString();
}

/**
 * Returns true if an unanswered prayer request has passed its `expires_at` timestamp.
 */
export function isPrayerExpired(
  expiresAt: string | null | undefined,
  isAnswered: boolean,
  now: Date = new Date()
): boolean {
  if (isAnswered || !expiresAt) return false;
  const ms = new Date(expiresAt).getTime();
  if (Number.isNaN(ms)) return false;
  return ms <= now.getTime();
}

/**
 * Splits prayer requests into active requests vs. past (answered or concluded) requests.
 */
export function partitionPrayers<
  T extends { is_answered: boolean; expires_at: string | null },
>(prayers: T[], now: Date = new Date()): { active: T[]; past: T[] } {
  const active: T[] = [];
  const past: T[] = [];
  for (const p of prayers) {
    if (p.is_answered || isPrayerExpired(p.expires_at, p.is_answered, now)) {
      past.push(p);
    } else {
      active.push(p);
    }
  }
  return { active, past };
}

/**
 * Formats a concise label for a prayer's open window (e.g. "Open until Dec 16" or "Concluded").
 */
export function formatPrayerWindowLabel(
  expiresAt: string | null | undefined,
  isAnswered: boolean,
  now: Date = new Date()
): string | null {
  if (isAnswered || !expiresAt) return null;
  if (isPrayerExpired(expiresAt, isAnswered, now)) {
    return "Concluded";
  }
  const date = new Date(expiresAt);
  if (Number.isNaN(date.getTime())) return null;
  const formatted = date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  return `Open until ${formatted}`;
}
