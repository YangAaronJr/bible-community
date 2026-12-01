import { describe, expect, it } from "vitest";
import { generateInviteCode } from "./invite-code";

describe("generateInviteCode", () => {
  it("generates a 6-character uppercase alphanumeric code without ambiguous chars", () => {
    const code = generateInviteCode();
    expect(code).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
  });

  it("avoids returning the excluded code", () => {
    const first = generateInviteCode();
    const rotated = generateInviteCode(first);
    expect(rotated).not.toBe(first);
    expect(rotated).toHaveLength(6);
  });
});
