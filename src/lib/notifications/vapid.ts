const DEFAULT_VAPID_SUBJECT = "mailto:rings@selah.app";
const BARE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Normalizes VAPID_SUBJECT into a valid `mailto:` or `https://` URL accepted by `web-push`.
 * Strips accidental quotes, whitespace, or trailing semicolons and prepends `mailto:` for bare emails.
 */
export function normalizeVapidSubject(raw: string | undefined | null): string {
  if (!raw) return DEFAULT_VAPID_SUBJECT;

  const cleaned = raw
    .trim()
    .replace(/[;,\s]+$/g, "")
    .replace(/^['"]|['"]$/g, "")
    .replace(/[;,\s]+$/g, "")
    .trim();

  if (!cleaned) return DEFAULT_VAPID_SUBJECT;

  if (/^mailto:/i.test(cleaned)) {
    const email = cleaned.slice("mailto:".length).trim();
    return BARE_EMAIL_RE.test(email)
      ? `mailto:${email}`
      : DEFAULT_VAPID_SUBJECT;
  }

  if (/^https?:\/\//i.test(cleaned)) {
    try {
      new URL(cleaned);
      return cleaned;
    } catch {
      return DEFAULT_VAPID_SUBJECT;
    }
  }

  if (BARE_EMAIL_RE.test(cleaned)) {
    return `mailto:${cleaned}`;
  }

  return DEFAULT_VAPID_SUBJECT;
}

export function cleanVapidKey(raw: string | undefined | null): string {
  if (!raw) return "";
  return raw
    .trim()
    .replace(/[;,\s]+$/g, "")
    .replace(/^['"]|['"]$/g, "")
    .replace(/[;=\s]+$/g, "")
    .trim();
}
