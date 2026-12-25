import type { Asset, Motion, Palette, PaletteKey, Shape } from "../contracts";

export interface PreparedShape {
  path: Path2D;
  len: number;
  fill: string;
  stroke: string;
  sw: number;
}
export interface PreparedPart {
  id: string;
  z: number;
  motion: Motion;
  pivot: [number, number];
  amp: number;
  shapes: PreparedShape[];
}
export interface PreparedAsset {
  asset: Asset;
  parts: PreparedPart[];
}
export type AssetMap = Record<string, PreparedAsset | undefined>;

export const SKETCH_MS = 1500;

const f = (n: number) => +n.toFixed(2);

/** Every shape becomes one path, so all of them can be sketched the same way. */
export function shapeToPath(s: Shape): string {
  switch (s.t) {
    case "path":
      return s.d;
    case "circle":
      return `M${f(s.x - s.r)} ${f(s.y)}a${s.r} ${s.r} 0 1 1 ${f(s.r * 2)} 0a${s.r} ${s.r} 0 1 1 ${f(-s.r * 2)} 0Z`;
    case "ellipse": {
      const a = ((s.rot ?? 0) * Math.PI) / 180;
      const dx = s.rx * Math.cos(a);
      const dy = s.rx * Math.sin(a);
      const arc = `A${s.rx} ${s.ry} ${s.rot ?? 0} 1 1`;
      return `M${f(s.x - dx)} ${f(s.y - dy)}${arc} ${f(s.x + dx)} ${f(s.y + dy)}${arc} ${f(s.x - dx)} ${f(s.y - dy)}Z`;
    }
    case "rect": {
      const r = Math.min(s.r ?? 0, s.w / 2, s.h / 2);
      if (!r) return `M${s.x} ${s.y}h${s.w}v${s.h}h${-s.w}Z`;
      const q = `a${r} ${r} 0 0 1`;
      return `M${f(s.x + r)} ${s.y}h${f(s.w - 2 * r)}${q} ${r} ${r}v${f(s.h - 2 * r)}${q} ${-r} ${r}h${f(-(s.w - 2 * r))}${q} ${-r} ${-r}v${f(-(s.h - 2 * r))}${q} ${r} ${-r}Z`;
    }
  }
}

/**
 * Turns drawing data into paths and measures them. Runs once per asset when it
 * loads, never inside draw(). The SVG element is only a ruler: it is never
 * attached to the page.
 */
export function prepareAsset(asset: Asset): PreparedAsset {
  const ruler = document.createElementNS("http://www.w3.org/2000/svg", "path");
  const parts = asset.parts
    .map((p) => ({
      id: p.id,
      z: p.z,
      motion: p.motion,
      pivot: p.pivot,
      amp: p.amp,
      shapes: p.shapes.map((s) => {
        const d = shapeToPath(s);
        ruler.setAttribute("d", d);
        let len = 0;
        try {
          len = ruler.getTotalLength();
        } catch {
          len = 0;
        }
        return { path: new Path2D(d), len, fill: s.fill ?? "none", stroke: s.stroke ?? "ink", sw: s.sw ?? 3.5 };
      }),
    }))
    .sort((a, b) => a.z - b.z);
  return { asset, parts };
}

/** A drawing is usable if it has something visible with a finite size. */
export function isDrawable(p: PreparedAsset): boolean {
  return p.parts.some((part) => part.shapes.some((s) => Number.isFinite(s.len) && s.len > 4));
}

export const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);
export const easeOut = (n: number) => 1 - Math.pow(1 - clamp01(n), 3);
export const easeInOut = (n: number) => {
  const x = clamp01(n);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

export function paint(key: string, palette: Palette): string | null {
  if (key === "none") return null;
  if (key[0] === "#") return key;
  return palette[key as PaletteKey] ?? palette.ink;
}

/** Local movement of one part. Pure function of time. */
export function applyMotion(ctx: CanvasRenderingContext2D, part: PreparedPart, tMs: number, seed: number, still: boolean) {
  if (still || part.motion === "idle") return;
  const [px, py] = part.pivot;
  const t = tMs + seed * 700;
  const turn = (a: number) => {
    ctx.translate(px, py);
    ctx.rotate(a);
    ctx.translate(-px, -py);
  };
  switch (part.motion) {
    case "sway":
      return turn(Math.sin(t / 900 + part.z) * 0.045 * part.amp);
    case "swing":
      return turn(Math.sin(t / 430) * 0.2 * part.amp);
    case "spin":
      return turn((t / 1000) * 1.7 * part.amp);
    case "bob":
      return ctx.translate(0, Math.sin(t / 520 + part.z) * 4 * part.amp);
    case "blink":
      ctx.globalAlpha *= 0.62 + 0.38 * Math.sin(t / 480);
  }
}

/**
 * Draws one part. `sinceMs` is the time since the drawing arrived: outlines
 * are traced first, then the fill fades in, staggered by z order.
 */
export function drawPart(
  ctx: CanvasRenderingContext2D,
  part: PreparedPart,
  index: number,
  count: number,
  sinceMs: number,
  palette: Palette,
  still: boolean,
) {
  const base = ctx.globalAlpha;
  const done = sinceMs >= SKETCH_MS;
  if (still && !done) ctx.globalAlpha = base * clamp01(sinceMs / 400);
  const start = count > 1 ? (index / count) * SKETCH_MS * 0.5 : 0;
  const traced = done || still ? 1 : clamp01((sinceMs - start) / (SKETCH_MS * 0.38));
  const filled = done || still ? 1 : clamp01((sinceMs - start - SKETCH_MS * 0.3) / 260);
  if (traced <= 0) return;
  for (const s of part.shapes) {
    const fill = paint(s.fill, palette);
    if (fill && filled > 0) {
      const a = ctx.globalAlpha;
      ctx.globalAlpha = a * filled;
      ctx.fillStyle = fill;
      ctx.fill(s.path);
      ctx.globalAlpha = a;
    }
    // A shape with no outline is still sketched, then the line fades away.
    const hidden = s.stroke === "none";
    if (hidden && filled >= 1) continue;
    const stroke = hidden ? palette.ink : paint(s.stroke, palette);
    if (!stroke || s.sw <= 0) continue;
    const a = ctx.globalAlpha;
    if (hidden) ctx.globalAlpha = a * (1 - filled) * 0.6;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = hidden ? 1.5 : s.sw;
    if (traced < 1) ctx.setLineDash([s.len * traced, s.len + 4]);
    ctx.stroke(s.path);
    if (traced < 1) ctx.setLineDash([]);
    ctx.globalAlpha = a;
  }
  ctx.globalAlpha = base;
}
