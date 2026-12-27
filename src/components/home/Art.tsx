"use client";
import { useCallback, useEffect, useRef, type RefObject } from "react";
import { SHOWCASES, showcaseAssets, type Showcase } from "@/fixtures/showcases";
import { useInView, useStill } from "@/lib/hooks/useMedia";
import { dropBackdrops } from "@/lib/render/backdrops";
import { drawAssetSquare } from "@/lib/render/draw";
import { drawTheatre, drawWide, type TroupeMember, type WideView } from "@/lib/render/poster";
import { stillTimeline } from "@/lib/state/timeline";
import { cx } from "../common/Button";

type Paint = (ctx: CanvasRenderingContext2D, tMs: number, moving: boolean) => void;

/**
 * One canvas that is a cached still until it is told to move. It paints when
 * it comes near the screen, repaints when its size settles, and loops only
 * while `live`. requestAnimationFrame stops by itself in hidden tabs. It paints
 * again if the browser dropped its pixels, or when the reader comes back.
 */
function useScene(ref: RefObject<HTMLCanvasElement | null>, paint: Paint, live: boolean, opaque = true) {
  const near = useInView(ref, "320px");
  const at = useRef(0);
  useEffect(() => {
    const canvas = ref.current;
    if (!near || !canvas) return;
    const ctx = canvas.getContext("2d", { alpha: !opaque });
    if (!ctx) return;
    const fit = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width === w && canvas.height === h) return;
      canvas.width = w;
      canvas.height = h;
      paint(ctx, at.current, false);
    };
    canvas.width = 1;
    fit();
    let settle: ReturnType<typeof setTimeout> | undefined;
    const watch = new ResizeObserver(() => {
      clearTimeout(settle);
      settle = setTimeout(fit, 120);
    });
    watch.observe(canvas);
    // A still is painted once, so it has to be told when that paint may be gone.
    const repaint = () => paint(ctx, at.current, false);
    const wake = () => {
      if (document.hidden) return;
      dropBackdrops();
      repaint();
    };
    canvas.addEventListener("contextrestored", repaint);
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("pageshow", wake);
    window.addEventListener("focus", wake);
    let raf = 0;
    if (live) {
      const from = performance.now() - at.current;
      let last = 0;
      const loop = (now: number) => {
        raf = requestAnimationFrame(loop);
        // Thirty pictures a second is plenty for idle motion, and kinder to a phone.
        if (now - last < 30) return;
        last = now;
        at.current = Math.max(1, now - from);
        paint(ctx, at.current, true);
      };
      raf = requestAnimationFrame(loop);
    }
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(settle);
      watch.disconnect();
      canvas.removeEventListener("contextrestored", repaint);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("pageshow", wake);
      window.removeEventListener("focus", wake);
    };
  }, [ref, near, live, paint, opaque]);
}

/** Where the hero keeps its words. The picture makes room there. */
export type Words = "side" | "foot";

/** A showcase scene in landscape. Posters and hero slides use the same picture. */
export function SceneCanvas({ showcase, live, words, className }: { showcase: Showcase; live: boolean; words?: Words; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const still = useStill();
  const paint = useCallback<Paint>(
    (ctx, tMs, moving) => {
      const { poster, story, scenes } = showcase;
      const timeline = { ...stillTimeline(scenes[poster.scene], story, !moving), durationMs: 1e9 };
      drawWide(ctx, story, showcaseAssets(showcase), timeline, poster.tMs + tMs, words ? heroView(poster.view, ctx.canvas, words, poster.aside) : poster.view);
    },
    [showcase, words],
  );
  useScene(ref, paint, live && !still);
  return <canvas ref={ref} aria-hidden className={cx("block", className)} />;
}

function heroView(v: WideView, c: HTMLCanvasElement, words: Words, aside: number): WideView {
  if (words === "foot") return { x: v.x, y: v.y - 14, h: v.h * 1.5 };
  const aspect = c.width / c.height;
  const snug = aspect < 1.5;
  const h = snug ? v.h * 1.14 : v.h;
  return { x: v.x - h * aspect * (snug ? aside + 0.02 : aside), y: v.y - (h - v.h) * 0.6, h };
}

const from = (slug: string) => SHOWCASES.find((s) => s.slug === slug) as Showcase;
type Spot = [slug: string, asset: string, x: number, y: number, scale: number, flip?: boolean];
const WIDE: Spot[] = [
  ["umbrella-elephant", "elephant", 0.8, 0.74, 0.76, true],
  ["peacock-mechanic", "peacock", 0.55, 0.74, 0.84],
  ["peacock-mechanic", "meena", 0.675, 0.79, 0.74],
  ["kite-and-crow", "crow", 0.455, 0.78, 0.46],
  ["kite-and-crow", "anu", 0.905, 0.8, 0.64, true],
];
/** Tablets: words on the side, but little room beside them. */
const SNUG: Spot[] = [
  ["peacock-mechanic", "peacock", 0.735, 0.73, 0.88],
  ["kite-and-crow", "crow", 0.545, 0.79, 0.44],
];
const TALL: Spot[] = [
  ["umbrella-elephant", "elephant", 0.72, 0.47, 0.52, true],
  ["peacock-mechanic", "peacock", 0.3, 0.47, 0.58],
  ["peacock-mechanic", "meena", 0.52, 0.52, 0.55],
];

/** The whole company, drawing itself onto an empty stage. */
export function TheatreCanvas({ live, words, className }: { live: boolean; words: Words; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const still = useStill();
  const paint = useCallback<Paint>(
    (ctx, tMs, moving) => {
      // The very first picture is already half sketched, so the stage is never empty.
      const finished = still || (!moving && tMs > 0);
      const tall = words === "foot";
      const troupe: TroupeMember[] = (tall ? TALL : ctx.canvas.width / ctx.canvas.height < 1.5 ? SNUG : WIDE).map(([slug, asset, x, y, scale, flip], i) => {
        const s = from(slug);
        return { asset: showcaseAssets(s)[asset] as TroupeMember["asset"], palette: s.palette, x, y, scale, flip, from: finished ? undefined : i * 380 - 760 };
      });
      drawTheatre(ctx, troupe, tMs, finished, tall ? 0.5 : 0.7);
    },
    [words, still],
  );
  useScene(ref, paint, live && !still);
  return <canvas ref={ref} aria-hidden className={cx("block", className)} />;
}

/** One drawing on its own. `sketchedTo` freezes it partway through being drawn. */
export function AssetArt({ slug, asset, sketchedTo, live = false, className }: { slug: string; asset: string; sketchedTo?: number; live?: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const still = useStill();
  const paint = useCallback<Paint>(
    (ctx, tMs, moving) => {
      const s = from(slug);
      const prepared = showcaseAssets(s)[asset];
      if (!prepared) return;
      // A moving sketch draws itself, rests, and starts again.
      const since = moving && sketchedTo !== undefined ? tMs % 3600 : sketchedTo;
      drawAssetSquare(ctx, prepared, s.palette, { since, tMs: moving ? tMs : 0, still: sketchedTo === undefined && !moving });
    },
    [slug, asset, sketchedTo],
  );
  useScene(ref, paint, live && !still, false);
  return <canvas ref={ref} aria-hidden className={cx("block", className)} />;
}
