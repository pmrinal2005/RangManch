/**
 * The listener's sketch, turned into an ordinary drawing: vector strokes become
 * an Asset, so it sketches itself in, moves, saves and exports like any other,
 * and never looks like a white rectangle pasted on the stage.
 */
import type { Asset, Scene, Shape, Story } from "../contracts";
import { WORDS } from "./words";

export interface Stroke {
  color: string;
  width: number;
  points: [number, number][];
}

export const DOODLE_COLORS = ["#2A1B3D", "#FF8A3D", "#D9456F", "#1F8A8C", "#F5B942", "#4C9A57", "#6C5CE7", "#FFF8EA"];
export const DOODLE_WIDTHS = [4, 9, 16];
const MAX_SHAPES = 40;
const MAX_PARTS = 8;

const round = (n: number) => Math.round(n * 10) / 10;

/** Evenly thins a long stroke, keeping both ends. */
function thin(points: [number, number][], max: number): [number, number][] {
  if (points.length <= max) return points;
  return Array.from({ length: max }, (_, i) => points[Math.round((i * (points.length - 1)) / (max - 1))]);
}

/** Null when there is nothing worth drawing. */
export function strokesToAsset(id: string, name: string, strokes: Stroke[]): Asset | null {
  const used = strokes.filter((s) => s.points.length).slice(-(MAX_SHAPES * (MAX_PARTS / 2)));
  const all = used.flatMap((s) => s.points);
  if (all.length < 2) return null;
  const pad = 14;
  const minX = Math.min(...all.map((p) => p[0])) - pad;
  const minY = Math.min(...all.map((p) => p[1])) - pad;
  const w = Math.max(40, Math.max(...all.map((p) => p[0])) - minX + pad);
  const h = Math.max(40, Math.max(...all.map((p) => p[1])) - minY + pad);
  const k = 200 / Math.max(w, h);
  const paths = used.map((s) => {
    const pts = thin(s.points, 200).map(([x, y]) => `${round((x - minX) * k)} ${round((y - minY) * k)}`);
    if (pts.length === 1) pts.push(pts[0]);
    return { d: `M ${pts[0]} L ${pts.slice(1).join(" ")}`, color: s.color, sw: Math.max(2.5, Math.min(20, s.width * k)) };
  });
  // A soft paper edge under the ink, like a sticker, then the strokes themselves.
  const halo: Shape[] = paths.map((p) => ({ t: "path", d: p.d, fill: "none", stroke: "#FFF8EA", sw: Math.min(24, p.sw + 7) }));
  const ink: Shape[] = paths.map((p) => ({ t: "path", d: p.d, fill: "none", stroke: p.color, sw: p.sw }));
  const parts: Asset["parts"] = [];
  [halo, ink].forEach((layer, l) => {
    for (let i = 0; i < layer.length && parts.length < (l + 1) * MAX_PARTS; i += MAX_SHAPES) {
      parts.push({ id: `${l ? "ink" : "edge"}-${i / MAX_SHAPES}`, z: l, motion: "idle", pivot: [0, 0], amp: 1, shapes: layer.slice(i, i + MAX_SHAPES) });
    }
  });
  return { id, name: name.slice(0, 60) || "drawing", w: round(w * k), h: round(h * k), parts, reviewed: true };
}

/** Removes what the eraser touches, splitting strokes where it cuts through. */
export function erase(strokes: Stroke[], x: number, y: number, radius: number): Stroke[] {
  return strokes.flatMap((s) => {
    const out: Stroke[] = [];
    let run: [number, number][] = [];
    for (const p of s.points) {
      if (Math.hypot(p[0] - x, p[1] - y) <= radius + s.width / 2) {
        if (run.length) out.push({ ...s, points: run });
        run = [];
      } else run.push(p);
    }
    if (run.length) out.push({ ...s, points: run });
    return out;
  });
}

/** Puts the drawing where everyone can see it: in front, in the emptiest part of the stage. */
export function placeDoodle(scene: Scene, asset: Asset, ref: string): Scene {
  const scale = Math.max(0.05, Math.min(5, 112 / Math.max(asset.w, asset.h)));
  const others = scene.place.filter((p) => p.ref !== ref).slice(0, 11);
  const room = (x: number) => Math.min(999, ...others.map((p) => Math.abs(p.x - x)));
  const x = [70, 290, 180].reduce((best, at) => (room(at) > room(best) ? at : best), 70);
  const mine = { ref, x, y: 530, scale, flip: false, z: 60, rot: 0, emotion: "happy" as const, enter: "none" as const, travel: 0 };
  return { ...scene, place: [...others, mine] };
}

/**
 * For finished stories, which never call the server: the drawing joins the
 * ending on this device, with a narrator line that names it.
 */
/** The cast entry that lets a story show the drawing. */
export function doodleEntity(story: Story, ref: string, name: string) {
  return { id: ref, name: name || "drawing", nameLocal: name || WORDS[story.language].thing, assetId: ref, hero: false };
}

export function withDoodle(story: Story, scenes: Scene[], asset: Asset, name: string, say = true): { story: Story; scenes: Scene[] } {
  const ref = asset.id;
  const entity = doodleEntity(story, ref, name);
  return {
    story: { ...story, entities: [...story.entities.filter((e) => e.id !== ref), entity].slice(-18) },
    scenes: scenes.map((s, i) => {
      const scene = placeDoodle(s, asset, ref);
      const id = `${s.id}-${ref}`.slice(-40).replace(/^-/, "s");
      // Line ids stay, so recorded voices still match.
      const said = i || !say ? [] : [{ id: `${ref}-said`, who: "narrator", text: WORDS[story.language].drawn(entity.nameLocal).slice(0, 240), emotion: "happy" as const }];
      return { ...scene, id, lines: [...said, ...scene.lines].slice(0, 6) };
    }),
  };
}
