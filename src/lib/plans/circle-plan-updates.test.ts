import { describe, expect, it } from "vitest";
import {
  canRestorePreviousPlan,
  formatPlanUpdateSummary,
} from "./circle-plan-updates";

describe("formatPlanUpdateSummary", () => {
  it("formats a plan change with previous plan and actor", () => {
    expect(
      formatPlanUpdateSummary({
        circleName: "Morning Circle",
        actorName: "Alice Johnson",
        planId: "nt-90",
        planTitle: "New Testament in 90 Days",
        previousPlanId: "gospels-psalms",
        previousPlanTitle: "Gospels & Psalms",
      })
    ).toEqual({
      title: "Morning Circle · Plan changed",
      subtitle:
        "Alice switched from Gospels & Psalms to New Testament in 90 Days",
    });
  });

  it("formats a newly set plan when there was no previous plan", () => {
    expect(
      formatPlanUpdateSummary({
        circleName: "Morning Circle",
        actorName: null,
        planId: "nt-90",
        planTitle: "New Testament in 90 Days",
        previousPlanId: null,
        previousPlanTitle: null,
      })
    ).toEqual({
      title: "Morning Circle · New plan",
      subtitle:
        "A circle member set the plan to New Testament in 90 Days",
    });
  });

  it("formats a cleared plan with attribution", () => {
    expect(
      formatPlanUpdateSummary({
        circleName: "Morning Circle",
        actorName: "Bob Smith",
        planId: null,
        planTitle: null,
        previousPlanId: "nt-90",
        previousPlanTitle: "New Testament in 90 Days",
      })
    ).toEqual({
      title: "Morning Circle · Plan cleared",
      subtitle: "Bob cleared New Testament in 90 Days",
    });
  });
});

describe("canRestorePreviousPlan", () => {
  it("returns true when previousPlanId differs from planId", () => {
    expect(
      canRestorePreviousPlan({ planId: "nt-90", previousPlanId: "gospels-psalms" })
    ).toBe(true);
    expect(
      canRestorePreviousPlan({ planId: null, previousPlanId: "nt-90" })
    ).toBe(true);
    expect(
      canRestorePreviousPlan({ planId: "nt-90", previousPlanId: null })
    ).toBe(true);
  });

  it("returns false when both are null or identical", () => {
    expect(
      canRestorePreviousPlan({ planId: null, previousPlanId: null })
    ).toBe(false);
    expect(
      canRestorePreviousPlan({ planId: "nt-90", previousPlanId: "nt-90" })
    ).toBe(false);
  });
});
