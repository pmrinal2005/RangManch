"use client";
import { useEffect, useRef } from "react";
import { draw } from "@/lib/render/draw";
import { engine, useApp } from "@/lib/state/engine";

/** The single animation loop. It asks the engine for the time, then draws. */
export function CanvasPlayer() {
  const ref = useRef<HTMLCanvasElement>(null);
  const { story, brief } = useApp();

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d", { alpha: false });
    if (!canvas || !ctx) return;
    const root = canvas.closest<HTMLElement>("[data-stage-area]");
    const size = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      if (canvas.width === w) return;
      canvas.width = w;
      canvas.height = Math.round((w * 16) / 9);
    };
    size();
    const watch = new ResizeObserver(size);
    watch.observe(canvas);
    let raf = 0;
    const loop = () => {
      // requestAnimationFrame stops by itself while the tab is hidden.
      raf = requestAnimationFrame(loop);
      const t = engine.frame();
      draw(ctx, engine.story, engine.assets, engine.timeline, t);
      const total = engine.timeline.durationMs;
      // Only the one small bar changes. Nothing else on the page restyles per frame.
      const bar = root?.querySelector<HTMLElement>("[data-progress]");
      if (bar) bar.style.transform = `scaleX(${Number.isFinite(total) ? Math.min(1, t / total).toFixed(3) : 0})`;
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      watch.disconnect();
    };
  }, []);

  return <canvas ref={ref} role="img" aria-label={story?.title ?? brief?.title ?? "Stage"} lang={story?.language} className="block size-full" />;
}
