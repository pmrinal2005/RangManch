"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { useStill } from "@/lib/hooks/useMedia";
import { cx } from "../common/Button";

/** Rounded bars either side of the mic. Only their scale changes. */
export function Waveform({
  bars = 48,
  height = 56,
  large,
  mode,
  levels,
  children,
}: {
  bars?: number;
  height?: number;
  /** Wider bars and a longer reach, for the Home composer. */
  large?: boolean;
  mode: "idle" | "live" | "flat";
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
        const goal = mode === "live" ? Math.max(0.08, target[i]) : mode === "flat" ? 0.06 : 0.2 + (still ? 0 : 0.13 * Math.sin(i * 0.42 + t / 620));
        shown[i] += (goal - shown[i]) * (goal > shown[i] ? 0.5 : 0.16);
        nodes[i].style.transform = `scaleY(${shown[i].toFixed(3)})`;
      }
      if (mode === "live" || !still) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mode, levels, still]);

  const side = (key: string) => (
    <span aria-hidden className={cx("relative flex min-w-0 flex-1 items-center justify-between overflow-hidden", large ? "max-w-[330px]" : "max-w-[230px]")} style={{ height }}>
      {Array.from({ length: bars / 2 }, (_, i) => (
        <span key={key + i} data-bar className={cx("h-full w-[3px] rounded-full bg-accent max-[400px]:w-0.5", large && "md:w-1")} style={{ transform: "scaleY(0.2)", opacity: mode === "live" ? 1 : 0.45 }} />
      ))}
      {mode === "flat" && <span className="travel absolute inset-y-0 left-0 w-1/3 bg-linear-to-r from-transparent via-accent/70 to-transparent" />}
    </span>
  );
  return (
    <div ref={root} className="flex w-full items-center justify-center gap-5">
      {side("l")}
      {children}
      {side("r")}
    </div>
  );
}
