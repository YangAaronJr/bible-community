export type ThemePreference = "light" | "dark" | "system";

export const THEME_STORAGE_KEY = "theme_preference";
export const THEME_CHANGE_EVENT = "theme-change";

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === "light" || value === "dark" || value === "system";
}

export function resolveIsDark(
  pref: ThemePreference,
  systemPrefersDark: boolean
): boolean {
  return pref === "dark" || (pref === "system" && systemPrefersDark);
}

export function readThemePreference(): ThemePreference {
  if (typeof window === "undefined") return "system";
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    return isThemePreference(raw) ? raw : "system";
  } catch {
    return "system";
  }
}

export function applyThemePreference(
  pref: ThemePreference,
  options: { persist?: boolean; dispatch?: boolean } = {}
): boolean {
  const { persist = true, dispatch = true } = options;
  if (typeof window === "undefined" || typeof document === "undefined") {
    return false;
  }

  const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const isDark = resolveIsDark(pref, systemDark);
  document.documentElement.classList.toggle("dark", isDark);

  if (persist) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, pref);
    } catch {
      // Ignore storage write errors
    }
  }

  if (dispatch) {
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  }

  return isDark;
}

export function syncThemeFromStorage(): boolean {
  return applyThemePreference(readThemePreference(), {
    persist: false,
    dispatch: false,
  });
}
