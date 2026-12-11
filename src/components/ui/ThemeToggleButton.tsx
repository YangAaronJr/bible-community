"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import {
  THEME_CHANGE_EVENT,
  THEME_STORAGE_KEY,
  applyThemePreference,
  syncThemeFromStorage,
} from "@/lib/ui/theme";

function subscribeToDarkMode(onStoreChange: () => void): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return () => {};
  }

  const observer = new MutationObserver(() => {
    onStoreChange();
  });
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });

  const handleStorage = (event: StorageEvent) => {
    if (event.key === THEME_STORAGE_KEY || event.key === null) {
      syncThemeFromStorage();
      onStoreChange();
    }
  };

  const mediaQuery =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-color-scheme: dark)")
      : null;

  const handleSystemChange = () => {
    syncThemeFromStorage();
    onStoreChange();
  };

  window.addEventListener("storage", handleStorage);
  window.addEventListener(THEME_CHANGE_EVENT, onStoreChange);
  mediaQuery?.addEventListener("change", handleSystemChange);

  return () => {
    observer.disconnect();
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(THEME_CHANGE_EVENT, onStoreChange);
    mediaQuery?.removeEventListener("change", handleSystemChange);
  };
}

function getDarkModeSnapshot(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.classList.contains("dark");
}

function getDarkModeServerSnapshot(): boolean {
  return false;
}

export default function ThemeToggleButton({
  className = "",
}: {
  className?: string;
}) {
  const isDark = useSyncExternalStore(
    subscribeToDarkMode,
    getDarkModeSnapshot,
    getDarkModeServerSnapshot
  );

  function toggleDarkMode() {
    if (typeof document === "undefined") return;
    const nextDark = !document.documentElement.classList.contains("dark");
    applyThemePreference(nextDark ? "dark" : "light");
  }

  return (
    <button
      type="button"
      onClick={toggleDarkMode}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className={`w-8 h-8 rounded-full bg-[#F4F1EA] hover:bg-[#EAE5DA] border border-[#E6E1D6] text-[#1F2937] flex items-center justify-center transition-colors cursor-pointer shrink-0 ${className}`}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-[#B47B44]" />
      ) : (
        <Moon className="w-4 h-4 text-[#4A6B5D]" />
      )}
    </button>
  );
}
