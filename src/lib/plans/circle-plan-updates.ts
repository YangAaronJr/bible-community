export interface CirclePlanUpdateDisplayInput {
  circleName: string;
  actorName: string | null;
  planId: string | null;
  planTitle: string | null;
  previousPlanId: string | null;
  previousPlanTitle: string | null;
}

/**
 * Formats an attributed summary for a Circle shared-plan change or clear event.
 */
export function formatPlanUpdateSummary(input: CirclePlanUpdateDisplayInput): {
  title: string;
  subtitle: string;
} {
  const actorFirst =
    input.actorName?.trim().split(/\s+/)[0] || "A circle member";

  if (!input.planId) {
    const prevLabel = input.previousPlanTitle || "the shared plan";
    return {
      title: `${input.circleName} · Plan cleared`,
      subtitle: `${actorFirst} cleared ${prevLabel}`,
    };
  }

  const nextLabel = input.planTitle || "a reading plan";
  if (input.previousPlanTitle) {
    return {
      title: `${input.circleName} · Plan changed`,
      subtitle: `${actorFirst} switched from ${input.previousPlanTitle} to ${nextLabel}`,
    };
  }

  return {
    title: `${input.circleName} · New plan`,
    subtitle: `${actorFirst} set the plan to ${nextLabel}`,
  };
}

/**
 * Returns true when a Circle plan update can be reverted to its previous state.
 */
export function canRestorePreviousPlan(input: {
  planId: string | null;
  previousPlanId: string | null;
}): boolean {
  return (input.previousPlanId ?? null) !== (input.planId ?? null);
}
