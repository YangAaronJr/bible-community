export type LeaveCircleMode = "last_member" | "transfer_required" | "standard";

export interface CircleLeaveMember {
  user_id: string;
  role: "member" | "leader";
}

/**
 * Determines which leave flow applies for the current user in a circle:
 * - "last_member": only 1 member remains; leaving will delete the circle.
 * - "transfer_required": current user is the sole remaining admin (creator or leader)
 *   while other members remain, so they must select a new leader first.
 * - "standard": another admin remains or the user is a regular member.
 */
export function getLeaveCircleMode(params: {
  currentUserId: string;
  createdBy: string;
  members: readonly CircleLeaveMember[];
}): LeaveCircleMode {
  const { currentUserId, createdBy, members } = params;

  if (members.length <= 1) {
    return "last_member";
  }

  const currentMember = members.find((m) => m.user_id === currentUserId);
  const isCreator = createdBy === currentUserId;
  const isLeader = currentMember?.role === "leader";

  if (!isCreator && !isLeader) {
    return "standard";
  }

  const hasOtherAdmin = members.some(
    (m) =>
      m.user_id !== currentUserId &&
      (m.role === "leader" || m.user_id === createdBy)
  );

  return hasOtherAdmin ? "standard" : "transfer_required";
}

/**
 * Returns remaining members eligible to receive circle leadership.
 */
export function getEligibleSuccessors<T extends CircleLeaveMember>(
  members: readonly T[],
  currentUserId: string
): T[] {
  return members.filter((m) => m.user_id !== currentUserId);
}

/**
 * Validates that a valid successor is selected when leadership transfer is required.
 */
export function validateLeaveCircleSelection(params: {
  mode: LeaveCircleMode;
  successorUserId: string;
  eligibleSuccessors: readonly CircleLeaveMember[];
}): string | null {
  const { mode, successorUserId, eligibleSuccessors } = params;
  if (mode !== "transfer_required") {
    return null;
  }

  if (!successorUserId) {
    return "Please select a new leader before leaving this circle.";
  }

  const isEligible = eligibleSuccessors.some(
    (m) => m.user_id === successorUserId
  );
  if (!isEligible) {
    return "Selected member is not eligible to become leader.";
  }

  return null;
}
