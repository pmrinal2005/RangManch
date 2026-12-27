"use client";
import { useSyncExternalStore } from "react";
import { THEME_KEY } from "./themeKey";

/**
 * Night Stage (dark, the default) or Storybook Morning (light). The choice lives
 * on <html data-mode>, so switching it never re-renders or remounts the app:
 * stories, audio, recording and typed text carry on untouched.
 * BOOT_SCRIPT in state/boot.ts sets it before the first paint.
 */
export type Mode = "dark" | "light";
export const THEME_BG: Record<Mode, string> = { dark: "#0B0B0D", light: "#FAF6F0" };

const listeners = new Set<() => void>();

export const getMode = (): Mode => (typeof document !== "undefined" && document.documentElement.dataset.mode === "light" ? "light" : "dark");

/** Paints the chosen mode. The drill keeps its own paper theme in both modes. */
export function applyTheme(path: string) {
  const drill = path.startsWith("/drill");
  const mode = getMode();
  document.documentElement.dataset.theme = drill ? "paper" : mode === "light" ? "storybook" : "stage";
  if (!drill) document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", THEME_BG[mode]));
}

/** Records the choice (the icon turns at once). `applyTheme` repaints when the wave is ready. */
export function setMode(mode: Mode) {
  document.documentElement.dataset.mode = mode;
  try {
    localStorage.setItem(THEME_KEY, mode);
  } catch {
    // Private windows may refuse. The choice still holds for this visit.
  }
  listeners.forEach((l) => l());
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export const useMode = (): Mode => useSyncExternalStore(subscribe, getMode, () => "dark");
