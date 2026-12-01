const INVITE_CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * Generates a 6-character uppercase circle invite code, excluding ambiguous
 * characters (0, O, 1, I) and optionally avoiding an existing code.
 */
export function generateInviteCode(excludeCode?: string): string {
  for (let attempt = 0; attempt < 10; attempt++) {
    let code = "";
    for (let i = 0; i < 6; i++) {
      code += INVITE_CODE_CHARS.charAt(
        Math.floor(Math.random() * INVITE_CODE_CHARS.length)
      );
    }
    if (!excludeCode || code !== excludeCode) {
      return code;
    }
  }
  return excludeCode ? `${excludeCode.slice(0, 5)}X` : "CIRCLE";
}
