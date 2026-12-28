"use client";
import { useEffect, useRef } from "react";
import { ratioOf } from "@/lib/format";
import { draw } from "@/lib/render/draw";
import { engine, useApp } from "@/lib/state/engine";

/** The single animation loop. It asks the engine for the time, then draws. */
export function CanvasPlayer() {
  const ref = useRef<HTMLCanvasElement>(null);
  const { story, brief, aspect, projectName } = useApp();

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d", { alpha: false });
    if (!canvas || !ctx) return;
    const size = () => {
      engine.setStageWidth(canvas.clientWidth);
      // Wide pictures are large on screen, so the backing store is capped.
      const w = Math.max(1, Math.min(1920, Math.round(canvas.clientWidth * Math.min(2, window.devicePixelRatio || 1))));
      const h = Math.round(w / ratioOf(aspect));
      if (canvas.width === w && canvas.height === h) return;
      canvas.width = w;
      canvas.height = h;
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
      // Only one small bar changes. Nothing else on the page restyles per frame.
      const total = engine.timeline.durationMs;
      const bar = document.querySelector<HTMLElement>("[data-progress]");
      if (bar) bar.style.transform = `scaleX(${Number.isFinite(total) ? Math.min(1, t / total).toFixed(3) : 0})`;
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      watch.disconnect();
    };
  }, [aspect]);

  return <canvas ref={ref} role="img" aria-label={projectName ?? story?.title ?? brief?.title ?? "Stage"} lang={story?.language} className="block size-full" />;
}
