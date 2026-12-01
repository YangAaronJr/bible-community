import { describe, expect, it } from "vitest";
import {
  getEligibleSuccessors,
  getLeaveCircleMode,
  validateLeaveCircleSelection,
} from "./leave-circle";

describe("getLeaveCircleMode", () => {
  it("returns last_member when only 1 member is in the circle", () => {
    expect(
      getLeaveCircleMode({
        currentUserId: "u1",
        createdBy: "u1",
        members: [{ user_id: "u1", role: "leader" }],
      })
    ).toBe("last_member");
  });

  it("returns transfer_required when sole creator leaves and other members exist", () => {
    expect(
      getLeaveCircleMode({
        currentUserId: "u1",
        createdBy: "u1",
        members: [
          { user_id: "u1", role: "member" },
          { user_id: "u2", role: "member" },
        ],
      })
    ).toBe("transfer_required");
  });

  it("returns transfer_required when sole remaining leader (non-creator) leaves", () => {
    expect(
      getLeaveCircleMode({
        currentUserId: "u2",
        createdBy: "u1-departed",
        members: [
          { user_id: "u2", role: "leader" },
          { user_id: "u3", role: "member" },
        ],
      })
    ).toBe("transfer_required");
  });

  it("returns standard when creator leaves and another leader already exists", () => {
    expect(
      getLeaveCircleMode({
        currentUserId: "u1",
        createdBy: "u1",
        members: [
          { user_id: "u1", role: "leader" },
          { user_id: "u2", role: "leader" },
          { user_id: "u3", role: "member" },
        ],
      })
    ).toBe("standard");
  });

  it("returns standard when a leader leaves and the creator is still a member", () => {
    expect(
      getLeaveCircleMode({
        currentUserId: "u2",
        createdBy: "u1",
        members: [
          { user_id: "u1", role: "member" },
          { user_id: "u2", role: "leader" },
          { user_id: "u3", role: "member" },
        ],
      })
    ).toBe("standard");
  });

  it("returns standard when a regular member leaves", () => {
    expect(
      getLeaveCircleMode({
        currentUserId: "u2",
        createdBy: "u1",
        members: [
          { user_id: "u1", role: "leader" },
          { user_id: "u2", role: "member" },
        ],
      })
    ).toBe("standard");
  });
});

describe("getEligibleSuccessors", () => {
  it("excludes the current user", () => {
    const members = [
      { user_id: "u1", role: "leader" as const },
      { user_id: "u2", role: "member" as const },
    ];
    expect(getEligibleSuccessors(members, "u1")).toEqual([
      { user_id: "u2", role: "member" },
    ]);
  });
});

describe("validateLeaveCircleSelection", () => {
  const successors = [{ user_id: "u2", role: "member" as const }];

  it("returns null when transfer is not required", () => {
    expect(
      validateLeaveCircleSelection({
        mode: "standard",
        successorUserId: "",
        eligibleSuccessors: successors,
      })
    ).toBeNull();
  });

  it("requires a successor when transfer_required", () => {
    expect(
      validateLeaveCircleSelection({
        mode: "transfer_required",
        successorUserId: "",
        eligibleSuccessors: successors,
      })
    ).toBe("Please select a new leader before leaving this circle.");
  });

  it("rejects an unknown successor id", () => {
    expect(
      validateLeaveCircleSelection({
        mode: "transfer_required",
        successorUserId: "u999",
        eligibleSuccessors: successors,
      })
    ).toBe("Selected member is not eligible to become leader.");
  });

  it("accepts a valid eligible successor", () => {
    expect(
      validateLeaveCircleSelection({
        mode: "transfer_required",
        successorUserId: "u2",
        eligibleSuccessors: successors,
      })
    ).toBeNull();
  });
});
