/**
 * Turns the drawing model's JSON (100x100 view box) into the renderer's asset
 * format, rejecting anything out of bounds. No dependencies and type-only
 * imports, so the app and the bake-off tools run exactly this code.
 */
import type { Asset, Part, Shape } from "../contracts";

export const DRAW_PROMPT_LIMITS = { parts: 12, shapes: 40, d: 700, min: -20, max: 120 };
const FILLS = ["primary", "secondary", "accent", "sky", "ground", "ink", "light", "none"] as const;
type Fill = (typeof FILLS)[number];
const MOTIONS = ["idle", "sway", "spin", "swing", "bob", "blink"] as const;

export class BadDrawing extends Error {}
const bad = (why: string): never => {
  throw new BadDrawing(why);
};

const num = (v: unknown, what: string): number =>
  typeof v === "number" && Number.isFinite(v) && v >= DRAW_PROMPT_LIMITS.min && v <= DRAW_PROMPT_LIMITS.max ? v : bad(`${what} out of range`);
const positive = (v: unknown, what: string): number => {
  const n = num(v, what);
  return n > 0 ? n : bad(`${what} not positive`);
};
const point = (v: unknown, what: string): [number, number] => (Array.isArray(v) && v.length === 2 ? [num(v[0], what), num(v[1], what)] : bad(`${what} is not a point`));

/** Only M L H V C S Q T A Z, with every coordinate inside the allowed box. */
export function checkPath(d: unknown): string {
  if (typeof d !== "string" || !d || d.length > DRAW_PROMPT_LIMITS.d) return bad("path length");
  if (!/^\s*M/.test(d) || !/^[MLHVCSQTAZ0-9\s,.\-]+$/.test(d)) return bad("path command");
  for (const [, cmd, args] of d.matchAll(/([MLHVCSQTAZ])([^MLHVCSQTAZ]*)/g)) {
    const values = (args.match(/-?(\d+\.?\d*|\.\d+)/g) ?? []).map(Number);
    if (cmd !== "Z" && !values.length) return bad("empty path command");
    values.forEach((v, i) => {
      // Arc rotation and flags are not coordinates.
      if (cmd === "A" && i % 7 >= 2 && i % 7 <= 4) return;
      num(v, "path number");
    });
  }
  return d;
}

function shape(raw: Record<string, unknown>): Shape {
  const fill: Fill = FILLS.includes(raw.fill as Fill) ? (raw.fill as Fill) : bad("fill");
  const paint = { fill, stroke: "ink" as const, sw: 2 };
  switch (raw.type) {
    case "path": {
      const d = checkPath(raw.d);
      // An open line with no fill is drawn a little bolder.
      return { t: "path", d, ...paint, sw: fill === "none" ? 2.6 : 2 };
    }
    case "ellipse":
      return { t: "ellipse", x: num(raw.cx, "cx"), y: num(raw.cy, "cy"), rx: positive(raw.rx, "rx"), ry: positive(raw.ry, "ry"), ...paint };
    case "rect":
      return { t: "rect", x: num(raw.x, "x"), y: num(raw.y, "y"), w: positive(raw.w, "w"), h: positive(raw.h, "h"), r: 2, ...paint };
    case "polygon": {
      const pts = Array.isArray(raw.points) && raw.points.length >= 3 && raw.points.length <= 24 ? raw.points.map((p) => point(p, "polygon")) : bad("polygon points");
      return { t: "path", d: `M${pts.map((p) => p.join(" ")).join("L")}Z`, ...paint };
    }
    default:
      return bad("shape type");
  }
}

export function toAsset(raw: unknown, id: string, name: string): Asset {
  const r = (raw ?? {}) as Record<string, unknown>;
  // A part with nothing in it draws nothing, so it is dropped rather than failing the drawing.
  const list = Array.isArray(r.parts) ? (r.parts as Record<string, unknown>[]).filter((p) => !(Array.isArray(p?.shapes) && !p.shapes.length)) : bad("no parts");
  if (!list.length || list.length > DRAW_PROMPT_LIMITS.parts) bad("part count");
  let total = 0;
  const parts: Part[] = list.map((p, i) => {
    const shapes = Array.isArray(p.shapes) && p.shapes.length ? (p.shapes as Record<string, unknown>[]) : bad("empty part");
    total += shapes.length;
    if (total > DRAW_PROMPT_LIMITS.shapes) bad("shape count");
    const motion = MOTIONS.find((m) => m === p.motion) ?? "idle";
    return { id: `p${i}`, z: typeof p.z === "number" ? Math.max(-50, Math.min(50, p.z)) : i, motion, pivot: point(p.pivot, "pivot"), amp: 0.8, shapes: shapes.map(shape) };
  });

  const asset: Asset = { id, name: name.slice(0, 60) || "drawing", w: 100, h: 100, parts, reviewed: false };

  const face = r.face as { eyes?: Record<string, unknown>[]; mouth?: Record<string, unknown> } | null | undefined;
  if (face?.eyes?.length && face.mouth) {
    const top = parts.reduce((a, b) => (b.z >= a.z ? b : a));
    asset.face = {
      part: top.id,
      eyes: face.eyes.slice(0, 2).map((e) => ({ x: num(e.x, "eye x"), y: num(e.y, "eye y"), r: Math.min(8, positive(e.r, "eye r")) })),
      mouth: { x: num(face.mouth.x, "mouth x"), y: num(face.mouth.y, "mouth y"), w: Math.min(30, positive(face.mouth.w, "mouth w")), kind: face.mouth.kind === "beak" ? "beak" : "mouth" },
      brows: false,
    };
  }
  return asset;
}
