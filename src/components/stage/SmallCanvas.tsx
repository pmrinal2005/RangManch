"use client";
import { useEffect, useRef } from "react";
import type { Scene, Story } from "@/lib/contracts";
import { draw, drawAssetSquare } from "@/lib/render/draw";
import { SKETCH_MS } from "@/lib/render/sketch";
import { engine } from "@/lib/state/engine";
import { stillTimeline } from "@/lib/state/timeline";

/** One drawing on its own. `sketch` makes it draw itself once. */
export function AssetCanvas({ assetId, story, tick, size, sketch }: { assetId: string; story: Story; tick: number; size: number; sketch?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    const asset = engine.assets[assetId];
    if (!canvas || !ctx || !asset) return;
    canvas.width = canvas.height = Math.round(size * Math.min(2, window.devicePixelRatio || 1));
    if (!sketch || engine.reduced) {
      drawAssetSquare(ctx, asset, story.palette, {});
      return;
    }
    let raf = 0;
    const from = performance.now();
    const loop = (now: number) => {
      const since = now - from;
      drawAssetSquare(ctx, asset, story.palette, { since, still: false, tMs: 0 });
      if (since < SKETCH_MS) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [assetId, story.palette, tick, size, sketch]);
  return <canvas ref={ref} aria-hidden className="block" style={{ width: size, height: size }} />;
}

/** A still of a scene for the strip under the stage. */
export function SceneStill({ scene, story, tick }: { scene: Scene; story: Story; tick: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    canvas.width = 160;
    canvas.height = Math.round((160 * 16) / 9);
    draw(ctx, story, engine.assets, stillTimeline(scene, story), 1);
  }, [scene, story, tick]);
  return <canvas ref={ref} aria-hidden className="absolute inset-0 size-full object-cover object-[50%_74%]" />;
}
