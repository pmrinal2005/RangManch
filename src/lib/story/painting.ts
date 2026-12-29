/**
 * Turns the model's backdrop JSON (360 x 640) into the renderer's painting.
 * A bad shape is dropped on its own; a painting that is left too sparse or
 * broken is rejected, and the preset backdrop stays. Type-only imports.
 */
import type { Painting, Shape } from "../contracts";

export class BadPainting extends Error {}

const HEX = /^#[0-9a-f]{6}$/i;
const LIMIT = { min: -200, max: 840, perLayer: 36, d: 900 };

const num = (v: unknown): number => {
  if (typeof v === "number" && Number.isFinite(v) && v >= LIMIT.min && v <= LIMIT.max) return v;
  throw new BadPainting("number out of range");
};
const size = (v: unknown) => {
  const n = num(v);
  if (n > 0) return n;
  throw new BadPainting("size");
};

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
const boxOf = (xs: number[], ys: number[]): Box => ({ x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) });

function pathBox(d: string): Box {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const [, cmd, args] of d.matchAll(/([MLHVCSQTAZ])([^MLHVCSQTAZ]*)/g)) {
    const v = (args.match(/-?(\d+\.?\d*|\.\d+)/g) ?? []).map(Number);
    if (cmd === "Z") continue;
    if (!v.length) throw new BadPainting("empty path command");
    v.forEach((n, i) => {
      if (cmd === "A") {
        if (i % 7 === 5) xs.push(num(n));
        if (i % 7 === 6) ys.push(num(n));
      } else if (cmd === "H") xs.push(num(n));
      else if (cmd === "V") ys.push(num(n));
      else (i % 2 ? ys : xs).push(num(n));
    });
  }
  if (!xs.length || !ys.length) throw new BadPainting("path has no size");
  return boxOf(xs, ys);
}

function shape(raw: unknown): { shape: Shape; box: Box; colour: string } {
  const r = (raw ?? {}) as Record<string, unknown>;
  const fill = typeof r.fill === "string" && (HEX.test(r.fill) || r.fill === "none") ? r.fill : null;
  if (!fill) throw new BadPainting("fill");
  const line = typeof r.stroke === "string" && HEX.test(r.stroke) ? r.stroke : null;
  const paint = { fill, stroke: line ?? "ink", sw: fill === "none" ? 3 : 1.6 };
  const colour = fill === "none" ? (line ?? "ink") : fill;
  switch (r.type) {
    case "path": {
      const d = r.d;
      if (typeof d !== "string" || d.length > LIMIT.d || !/^\s*M/.test(d) || !/^[MLHVCSQTAZ0-9\s,.\-]+$/.test(d)) throw new BadPainting("path");
      return { shape: { t: "path", d, ...paint }, box: pathBox(d), colour };
    }
    case "ellipse": {
      const [x, y, rx, ry] = [num(r.cx), num(r.cy), size(r.rx), size(r.ry)];
      return { shape: { t: "ellipse", x, y, rx, ry, ...paint }, box: boxOf([x - rx, x + rx], [y - ry, y + ry]), colour };
    }
    case "rect": {
      const [x, y, w, h] = [num(r.x), num(r.y), size(r.w), size(r.h)];
      return { shape: { t: "rect", x, y, w, h, r: 2, ...paint }, box: boxOf([x, x + w], [y, y + h]), colour };
    }
    case "polygon": {
      const points = r.points;
      if (!Array.isArray(points) || points.length < 3 || points.length > 32) throw new BadPainting("polygon");
      const p = points.map((q) => {
        if (!Array.isArray(q) || q.length !== 2) throw new BadPainting("point");
        return [num(q[0]), num(q[1])];
      });
      return { shape: { t: "path", d: `M${p.map((q) => q.join(" ")).join("L")}Z`, ...paint }, box: boxOf(p.map((q) => q[0]), p.map((q) => q[1])), colour };
    }
    default:
      throw new BadPainting("shape type");
  }
}

export function toPainting(raw: unknown, id: string): Painting {
  const r = (raw ?? {}) as Record<string, unknown>;
  if (typeof r.sky !== "string" || !HEX.test(r.sky) || typeof r.ground !== "string" || !HEX.test(r.ground)) throw new BadPainting("sky or ground colour");
  const horizon = typeof r.horizon === "number" && Number.isFinite(r.horizon) ? Math.round(Math.max(390, Math.min(450, r.horizon))) : 430;

  const colours = new Set<string>([r.sky.toLowerCase(), r.ground.toLowerCase()]);
  const boxes: Box[] = [];
  const layer = (list: unknown, landmarks = false): Shape[] => {
    const out: Shape[] = [];
    for (const item of Array.isArray(list) ? list : []) {
      if (out.length >= LIMIT.perLayer) break;
      try {
        const s = shape(item);
        const { x0, y0, x1, y1 } = s.box;
        // A slab over the whole picture would hide the sky, the landmarks or both.
        if (Math.min(x1, 360) - Math.max(x0, 0) > 320 && Math.min(y1, 640) - Math.max(y0, 0) > 440) continue;
        // Landmarks nobody can see do not count.
        if (x1 <= 0 || x0 >= 360 || y1 <= 0 || y0 >= 640) continue;
        out.push(s.shape);
        colours.add(s.colour.toLowerCase());
        if (landmarks) boxes.push(s.box);
      } catch {
        // Drop this shape only.
      }
    }
    return out;
  };
  const painting: Painting = { id, sky: r.sky, ground: r.ground, horizon, celestial: layer(r.celestial), far: layer(r.far), mid: layer(r.mid, true), floor: layer(r.floor) };

  const total = painting.celestial.length + painting.far.length + painting.mid.length + painting.floor.length;
  if (painting.mid.length < 3 || total < 7) throw new BadPainting(`too sparse (${total} shapes, ${painting.mid.length} landmarks)`);
  if (colours.size < 4) throw new BadPainting("too few colours");
  const all = boxOf(boxes.flatMap((b) => [Math.max(0, b.x0), Math.min(360, b.x1)]), boxes.flatMap((b) => [b.y0, b.y1]));
  // Landmarks must spread across the picture and stand where the camera looks.
  if (all.x1 - all.x0 < 150 || all.y1 - all.y0 < 70 || all.y1 < 220 || all.y0 > horizon - 30) throw new BadPainting("landmarks are too small or out of view");
  return painting;
}
