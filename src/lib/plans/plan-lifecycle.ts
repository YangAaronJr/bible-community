import { chapterKey, type ChapterRef } from "@/lib/plans/reading-plans";

export type PlanKeyKind = "preset" | "custom" | "circle";

export function makePlanKey(kind: PlanKeyKind, id: string): string {
  return `${kind}:${id}`;
}

export interface PlanProgressSummary {
  completed: number;
  total: number;
  pct: number;
  isComplete: boolean;
}

/**
 * Computes per-plan progress against a plan's chapter sequence.
 */
export function computePlanProgress(
  sequence: ChapterRef[],
  completedKeys: { has(key: string): boolean }
): PlanProgressSummary {
  const total = sequence.length;
  if (total === 0) {
    return { completed: 0, total: 0, pct: 0, isComplete: false };
  }

  let completed = 0;
  for (const ch of sequence) {
    if (completedKeys.has(chapterKey(ch.book, ch.chapter))) {
      completed++;
    }
  }

  const pct = Math.min(100, Math.round((completed / total) * 100));
  return {
    completed,
    total,
    pct,
    isComplete: completed >= total,
  };
}

export interface SeededPlanChapterRow {
  user_id: string;
  plan_key: string;
  book: string;
  chapter: number;
  completed_at: string;
}

/**
 * Builds rows to seed `plan_chapter_progress` when the user opts into
 * "Count previously read chapters" while starting a new plan.
 */
export function buildSeededChapterRows(
  userId: string,
  planKey: string,
  sequence: ChapterRef[],
  lifetimeCompletedKeys: { has(key: string): boolean },
  nowIso: string = new Date().toISOString()
): SeededPlanChapterRow[] {
  const seen = new Set<string>();
  const rows: SeededPlanChapterRow[] = [];

  for (const ch of sequence) {
    const k = chapterKey(ch.book, ch.chapter);
    if (seen.has(k)) continue;
    seen.add(k);
    if (lifetimeCompletedKeys.has(k)) {
      rows.push({
        user_id: userId,
        plan_key: planKey,
        book: ch.book,
        chapter: ch.chapter,
        completed_at: nowIso,
      });
    }
  }

  return rows;
}

/**
 * Groups raw `plan_chapter_progress` rows into a Map of `plan_key -> Set<chapterKey>`.
 */
export function groupPlanProgressByKey(
  rows: ReadonlyArray<{ plan_key: string; book: string; chapter: number }>
): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const row of rows) {
    let set = map.get(row.plan_key);
    if (!set) {
      set = new Set<string>();
      map.set(row.plan_key, set);
    }
    set.add(chapterKey(row.book, row.chapter));
  }
  return map;
}

export function formatCompletionDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/**
 * Checks whether a plan's chapter sequence includes a given book & chapter.
 */
export function planContainsChapter(
  sequence: ReadonlyArray<ChapterRef>,
  book: string,
  chapter: number
): boolean {
  const target = chapterKey(book, chapter);
  return sequence.some((ch) => chapterKey(ch.book, ch.chapter) === target);
}

/**
 * Determines whether the Bible Reader should display a chapter as "Chapter Read".
 * When the chapter belongs to one or more active plans, per-plan progress takes
 * precedence over lifetime Journey history so restarted/fresh plans stay accurate.
 */
export function resolveReaderCompletionStatus(params: {
  hasLifetimeRead: boolean;
  matchingActivePlanKeys: ReadonlyArray<string>;
  completedActivePlanKeys: { has(key: string): boolean };
}): boolean {
  if (params.matchingActivePlanKeys.length > 0) {
    return params.matchingActivePlanKeys.every((pk) =>
      params.completedActivePlanKeys.has(pk)
    );
  }
  return params.hasLifetimeRead;
}
