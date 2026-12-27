"use client";
import { Moon, Sun } from "lucide-react";
import { useRef, useState, type MouseEvent } from "react";
import { applyTheme, setMode, useMode, type Mode } from "@/lib/theme";
import { runThemeWave, waveBusy } from "@/lib/themeWave";

/** Sun on the Night Stage, moon on Storybook Morning: the icon shows where a press leads. */
export function ThemeToggle() {
  const mode = useMode();
  const [pressed, setPressed] = useState(false);
  const release = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const toggle = (e: MouseEvent<HTMLButtonElement>) => {
    if (waveBusy()) return; // one calm wave at a time
    // Keyboard presses get the same give as a pointer, which :active alone would miss.
    setPressed(true);
    clearTimeout(release.current);
    release.current = setTimeout(() => setPressed(false), 220);

    const box = e.currentTarget.getBoundingClientRect();
    const to: Mode = mode === "dark" ? "light" : "dark";
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduce";
    setMode(to);
    void runThemeWave({
      at: { x: box.left + box.width / 2, y: box.top + box.height / 2 },
      to,
      calm,
      apply: () => applyTheme(window.location.pathname),
    });
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={mode === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      data-pressed={pressed || undefined}
      className="theme-toggle relative grid size-9 shrink-0 place-items-center rounded-full border border-line-strong bg-surface-1 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      {/* Which icon shows is decided by <html data-mode> in CSS, so nothing flickers on load. */}
      <Sun size={17} strokeWidth={2} aria-hidden className="theme-icon theme-sun" />
      <Moon size={17} strokeWidth={2} aria-hidden className="theme-icon theme-moon" />
    </button>
  );
}
