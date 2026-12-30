"use client";
import { useEffect, useRef, type RefObject } from "react";
import { showcaseAssets, showcaseIn, SHOWCASES, type Showcase } from "@/fixtures/showcases";
import type { Lang, Scene, Story } from "@/lib/contracts";
import { useInView, useStill } from "@/lib/hooks/useMedia";
import { dropBackdrops } from "@/lib/render/backdrops";
import { drawPlaces } from "@/lib/render/draw";
import { drawWide, type WideView } from "@/lib/render/poster";
import { easeOut, type AssetMap } from "@/lib/render/sketch";
import { estimateMs, PRESENT, syntheticEnvelope, type Timeline, type TimedLine } from "@/lib/state/timeline";

/*
 * The landing page paints with the studio's own renderer and showcase stories,
 * so what a visitor scrolls through is the product, not a picture of it.
 */

export const showcase = (slug: string) => SHOWCASES.find((s) => s.slug === slug) as Showcase;
/** A showcase told in another language, with the same drawings. */
export const told = (slug: string, lang: Lang) => showcaseIn(showcase(slug), lang);
export const assetsOf = (slug: string): AssetMap => showcaseAssets(showcase(slug));

export const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
/** How far `p` has travelled from a to b, as 0..1. */
export const between = (p: number, a: number, b: number) => clamp((p - a) / (b - a));

export type Paint = (ctx: CanvasRenderingContext2D, now: number) => void;

/**
 * Paints about thirty times a second while the canvas is on screen. With calm
 * motion it paints only when `wake` is called, for example after a scroll.
 */
export function useStage(ref: RefObject<HTMLCanvasElement | null>, paint: Paint, live = true, maxDpr = 1.5): RefObject<() => void> {
  const near = useInView(ref, "160px");
  const still = useStill();
  const wake = useRef<() => void>(() => undefined);
  const latest = useRef(paint);
  useEffect(() => {
    latest.current = paint;
    wake.current();
  }, [paint]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d", { alpha: false });
    if (!near || !canvas || !ctx) return;
    const moving = live && !still;
    let raf = 0;
    let queued = 0;
    let last = 0;
    const once = () => latest.current(ctx, moving ? performance.now() : 0);
    const fit = () => {
      const dpr = Math.min(maxDpr, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      once();
    };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < 30) return;
      last = now;
      latest.current(ctx, now);
    };
    wake.current = () => {
      if (moving || queued) return;
      queued = requestAnimationFrame(() => {
        queued = 0;
        once();
      });
    };
    const restore = () => {
      if (document.hidden) return;
      dropBackdrops();
      once();
    };
    fit();
    const sizes = new ResizeObserver(fit);
    sizes.observe(canvas);
    canvas.addEventListener("contextrestored", once);
    document.addEventListener("visibilitychange", restore);
    if (moving) raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(queued);
      sizes.disconnect();
      canvas.removeEventListener("contextrestored", once);
      document.removeEventListener("visibilitychange", restore);
      wake.current = () => undefined;
    };
  }, [ref, near, live, still, maxDpr]);
  return wake;
}

/** The clock `paint` runs on. For events and effects, never for rendering. */
export const clockNow = () => performance.now();

/** One line being spoken: which, and when it began (in the clock `paint` receives). */
export interface Speaking {
  id: string;
  since: number;
}

export interface Beat {
  story: Story;
  assets: AssetMap;
  scene: Scene;
  now: number;
  view: WideView;
  still: boolean;
  speaking?: Speaking | null;
  /** How far into its own sketch each drawing is, in ms. Anything left out is finished. */
  sketch?: Record<string, number>;
  /** 0..1 for characters who walk on from the side. */
  entrance?: number;
  /** Set for scenes that run on their own clock: when the scene began, and its length. */
  from?: number;
  length?: number;
  /** 0..1 of blank paper over the scenery, under the characters. */
  paper?: number;
  font?: string;
}

/** One frame of a scene. The clock keeps running, so everyone breathes even when the scroll rests. */
export function paintBeat(ctx: CanvasRenderingContext2D, b: Beat) {
  const own = b.from !== undefined;
  const t = own ? Math.max(1, b.now - (b.from as number)) : b.now;
  let scene = b.scene;
  if (b.entrance !== undefined) {
    const k = easeOut(b.entrance);
    scene = {
      ...scene,
      place: scene.place.map((p) =>
        p.enter === "none" ? p : { ...p, enter: "none", x: p.x + (p.enter === "left" ? -1 : 1) * 420 * (1 - k), y: p.y - Math.abs(Math.sin(k * Math.PI * 4)) * 10 * (1 - k) },
      ),
    };
  }
  const line = b.speaking && scene.lines.find((l) => l.id === b.speaking?.id);
  const lines: TimedLine[] = [];
  if (line && b.speaking && !b.still) {
    const ms = estimateMs(line.text);
    const startMs = own ? b.speaking.since - (b.from as number) : b.speaking.since;
    lines.push({ id: line.id, who: line.who, text: line.text, emotion: line.emotion, startMs, endMs: startMs + ms, envelope: envelope(ms), voiced: false });
  }
  const timeline: Timeline = {
    scene,
    lines,
    durationMs: own ? (b.length ?? 4000) : 1e12,
    lang: b.story.language,
    font: b.font ?? "sans-serif",
    arrivals: Object.fromEntries(b.story.entities.map((e) => [e.assetId, b.sketch && e.assetId in b.sketch ? t - b.sketch[e.assetId] : PRESENT])),
    captions: false,
    reduced: b.still && !b.sketch,
  };
  if (!b.paper) return drawWide(ctx, b.story, b.assets, timeline, t, b.view);
  drawWide(ctx, b.story, b.assets, { ...timeline, scene: { ...scene, place: [] } }, t, b.view);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = b.paper;
  ctx.fillStyle = b.story.palette.light;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
  drawPlaces(ctx, b.story, b.assets, timeline, t);
}

const envelopes = new Map<number, number[]>();
function envelope(ms: number) {
  let e = envelopes.get(ms);
  if (!e) envelopes.set(ms, (e = syntheticEnvelope(ms)));
  return e;
}

/** A window that always keeps `wide` stage units in view, with the ground near the bottom. */
export function viewFor(canvas: HTMLCanvasElement, opts: { x?: number; wide?: number; tall?: number; foot?: number; push?: number } = {}): WideView {
  const { x = 180, wide = 368, tall = 450, foot = 640, push = 0 } = opts;
  const h = Math.max(tall, wide / (canvas.width / canvas.height)) * (1 - push);
  // Never above the painted sky; the ground carries on by itself.
  return { x, y: Math.max(0, foot - h), h };
}
