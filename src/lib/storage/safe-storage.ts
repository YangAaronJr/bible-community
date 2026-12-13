/**
 * Safe localStorage helpers that guard against SecurityError / QuotaExceededError
 * in restricted WebViews and private-browsing modes.
 */
export function safeGetStorageItem(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSetStorageItem(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage write errors in restricted WebViews/private mode
  }
}
