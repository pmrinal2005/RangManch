"use client";
import { useEffect, useRef } from "react";
import type { Scene, Story } from "@/lib/contracts";
import { FRAMES, ratioOf, type AspectId } from "@/lib/format";
import { draw, drawAssetSquare } from "@/lib/render/draw";
import { keepPainted, LASTING } from "@/lib/render/lasting";
import { drawWide } from "@/lib/render/poster";
import { SKETCH_MS } from "@/lib/render/sketch";
import { engine } from "@/lib/state/engine";
import { stillTimeline } from "@/lib/state/timeline";

/** One drawing on its own. `sketch` makes it draw itself once. */
export function AssetCanvas({ assetId, story, tick, size, sketch }: { assetId: string; story: Story; tick: number; size: number; sketch?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d", LASTING);
    const asset = engine.assets[assetId];
    if (!canvas || !ctx || !asset) return;
    const moving = Boolean(sketch) && !engine.reduced;
    const from = performance.now();
    const paint = (now = performance.now()) => {
      const px = Math.round(size * Math.min(2, window.devicePixelRatio || 1));
      if (canvas.width !== px) canvas.width = canvas.height = px;
      drawAssetSquare(ctx, asset, story.palette, moving ? { since: now - from, still: false, tMs: 0 } : {});
    };
    let raf = 0;
    const loop = (now: number) => {
      paint(now);
      if (now - from < SKETCH_MS) raf = requestAnimationFrame(loop);
    };
    if (moving) raf = requestAnimationFrame(loop);
    else paint();
    const stop = keepPainted(canvas, () => paint());
    return () => {
      cancelAnimationFrame(raf);
      stop();
    };
  }, [assetId, story.palette, tick, size, sketch]);
  return <canvas ref={ref} aria-hidden className="block" style={{ width: size, height: size }} />;
}

/** What stands in for a drawing that did not work out. Same friendly face as on the stage. */
export function SimpleShape({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden fill="none" stroke="#241A2B" strokeWidth="2">
      <rect x="8" y="5" width="24" height="31" rx="10" fill="#FFFDF5" strokeDasharray="4 3.5" />
      <path d="M16 18h.1M24 18h.1" strokeWidth="3.6" strokeLinecap="round" />
      <path d="M17 24q3 2.4 6 0" strokeLinecap="round" />
    </svg>
  );
}

/** A still of a scene for the strip under the stage. */
export function SceneStill({ scene, story, tick, aspect = "9:16" }: { scene: Scene; story: Story; tick: number; aspect?: AspectId }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d", LASTING);
    if (!canvas || !ctx) return;
    const paint = () => {
      if (aspect === "9:16") {
        canvas.width = canvas.height = 144;
        drawWide(ctx, story, engine.assets, stillTimeline(scene, story), 1, { x: 180, y: 232, h: 340 });
        return;
      }
      // Any other shape shows the whole frame, staged as the player stages it.
      canvas.width = 216;
      canvas.height = Math.round(216 / ratioOf(aspect));
      draw(ctx, story, engine.assets, { ...stillTimeline(scene, story), frame: FRAMES[aspect] }, 600);
    };
    paint();
    return keepPainted(canvas, paint);
  }, [scene, story, tick, aspect]);
  return <canvas ref={ref} aria-hidden className="absolute inset-0 size-full" />;
}
