"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { useStill } from "@/lib/hooks/useMedia";

/** Rounded bars either side of the orb. Only their scale changes. */
export function Waveform({
  bars = 48,
  height = 64,
  mode,
  levels,
  children,
}: {
  bars?: number;
  height?: number;
  mode: "idle" | "live" | "collapsed";
  levels: (out: Float32Array) => void;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const still = useStill();

  useEffect(() => {
    const nodes = Array.from(root.current?.querySelectorAll<HTMLElement>("[data-bar]") ?? []);
    const target = new Float32Array(nodes.length);
    const shown = new Float32Array(nodes.length).fill(0.12);
    let raf = 0;
    const tick = (t: number) => {
      if (mode === "live") levels(target);
      for (let i = 0; i < nodes.length; i++) {
        const goal =
          mode === "live" ? Math.max(0.08, target[i]) : mode === "collapsed" ? 0.05 : 0.2 + (still ? 0 : 0.13 * Math.sin(i * 0.42 + t / 620));
        shown[i] += (goal - shown[i]) * (goal > shown[i] ? 0.5 : 0.16);
        nodes[i].style.transform = `scaleY(${shown[i].toFixed(3)})`;
      }
      if (mode === "live" || !still) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mode, levels, still]);

  const side = (from: number) => (
    <span aria-hidden className="relative flex min-w-0 flex-1 items-center justify-between overflow-hidden" style={{ height }}>
      {Array.from({ length: bars / 2 }, (_, i) => (
        <span key={from + i} data-bar className="h-full w-[3px] max-w-[45%] rounded-full bg-accent" style={{ transform: "scaleY(0.12)", opacity: 0.35 + 0.65 * (from ? 1 - i / (bars / 2) : i / (bars / 2)) }} />
      ))}
      {mode === "collapsed" && <span className="travel absolute left-0 top-1/2 h-1 w-1/4 -translate-y-1/2 rounded-full bg-accent" />}
    </span>
  );
  return (
    <div ref={root} className="flex w-full items-center gap-4 md:gap-6">
      {side(0)}
      {children}
      {side(bars / 2)}
    </div>
  );
}
