/**
 * Layout compiler: the model says who is in a scene and how they relate; this
 * code decides where everyone stands on the 9:16 stage (360 x 640, x and y are
 * the bottom centre of a drawing). Pure and deterministic.
 */
import type { Emotion, Placement } from "../contracts";

export const RELATIONS = ["on", "under", "inside", "beside", "behind", "above", "holding", "riding"] as const;
export type RelationType = (typeof RELATIONS)[number];
export const ACTIONS = ["enter", "exit", "move_to", "jump", "fly", "shake", "grow", "spin", "idle"] as const;
export type Action = (typeof ACTIONS)[number];

export interface SemanticActor {
  id: string;
  action: Action;
  mood: Emotion;
}
export interface Relation {
  a: string;
  type: RelationType;
  b: string;
}
/** Size of one entity: drawing units, and the height it should have on stage. */
export interface Body {
  w: number;
  h: number;
  stageH: number;
  /** Sized from the species guide, so big and small are kept true to each other. */
  real?: boolean;
}

const GROUND = 520;
const MAX_Y = 545;

interface Node {
  id: string;
  scale: number;
  w: number;
  h: number;
  x: number;
  y: number;
  z: number;
}

/**
 * "holding" and "riding" read as "a holds b" / "a rides b". The one that has to
 * be placed second depends on the other. Later relations that would give a node
 * two bases, or close a loop, are ignored.
 */
export function resolveRelations(ids: string[], relations: Relation[]): Map<string, { base: string; type: RelationType }> {
  const known = new Set(ids);
  const on = new Map<string, { base: string; type: RelationType }>();
  for (const r of relations) {
    if (!known.has(r.a) || !known.has(r.b) || r.a === r.b) continue;
    const [child, base] = r.type === "holding" ? [r.b, r.a] : [r.a, r.b];
    if (on.has(child)) continue;
    let walk: string | undefined = base;
    while (walk && walk !== child) walk = on.get(walk)?.base;
    if (walk === child) continue;
    on.set(child, { base, type: r.type });
  }
  return on;
}

export function compilePlacements(actors: SemanticActor[], relations: Relation[], bodies: Record<string, Body>, focus?: string): Placement[] {
  const unique = actors.filter((a, i) => bodies[a.id] && actors.findIndex((b) => b.id === a.id) === i).slice(0, 8);
  const ids = unique.map((a) => a.id);
  const deps = resolveRelations(ids, relations);
  const crowd = ids.length - deps.size;
  let fit = crowd >= 4 ? 0.72 : crowd === 3 ? 0.85 : 1;
  // Big true-to-life animals shrink together, so their sizes stay relative and they do not pile up.
  if (ids.some((id) => bodies[id].real)) {
    const span = ids.filter((id) => !deps.has(id)).reduce((n, id) => n + (bodies[id].w * bodies[id].stageH) / bodies[id].h, 0);
    fit = Math.min(fit, Math.max(0.6, 372 / Math.max(1, span)));
  }

  const nodes = new Map<string, Node>(
    ids.map((id) => {
      const b = bodies[id];
      const scale = (b.stageH / b.h) * fit;
      return [id, { id, scale, w: b.w * scale, h: b.h * scale, x: 180, y: GROUND, z: 2 }];
    }),
  );

  // Unrelated actors spread across the thirds; the focus takes the first spot.
  const roots = ids.filter((id) => !deps.has(id)).sort((a, b) => Number(b === focus) - Number(a === focus));
  const spots = roots.length <= 1 ? [180] : roots.length === 2 ? [110, 260] : roots.length === 3 ? [180, 68, 292] : [130, 240, 55, 305];
  roots.forEach((id, i) => {
    const n = nodes.get(id)!;
    n.x = spots[i % spots.length];
    n.y = GROUND - (i >= spots.length ? 40 : 0);
    // The smaller of two neighbours stands in front.
    if (bodies[id].real) n.z = 2 + Math.max(0, 1 - n.h / 300) * 0.5;
  });

  // Known sizes differ a lot, so fixed spots would bury one animal behind another:
  // keep the left-to-right order and share the width by how wide each one is.
  if (roots.length > 1 && roots.some((id) => bodies[id].real)) {
    const row = roots.map((id) => nodes.get(id)!).sort((a, b) => a.x - b.x);
    const gap = (360 - row.reduce((n, a) => n + a.w, 0)) / (row.length + 1);
    let edge = 0;
    for (const n of row) {
      n.x = edge + gap + n.w / 2;
      edge += gap + n.w;
    }
  }

  const done = new Set(roots);
  const place = (id: string) => {
    if (done.has(id)) return;
    const dep = deps.get(id)!;
    place(dep.base);
    const a = nodes.get(id)!;
    const b = nodes.get(dep.base)!;
    const side = b.x <= 180 ? 1 : -1;
    const shrink = (k: number) => {
      a.scale *= k;
      a.w *= k;
      a.h *= k;
    };
    switch (dep.type) {
      case "on":
        Object.assign(a, { x: b.x, y: b.y - b.h * 0.82, z: b.z + 1 });
        break;
      case "riding":
        Object.assign(a, { x: b.x, y: b.y - b.h * 0.55, z: b.z + 1 });
        break;
      case "above":
        Object.assign(a, { x: b.x, y: b.y - b.h - 24, z: b.z });
        break;
      case "under": {
        // The base is lifted so what is under it stays visible on the floor.
        Object.assign(a, { x: b.x, y: b.y, z: b.z + 1 });
        b.y -= Math.min(a.h * 0.65, 140);
        break;
      }
      case "inside":
        shrink(0.6);
        Object.assign(a, { x: b.x, y: b.y - b.h * 0.18, z: b.z + 1 });
        break;
      case "behind":
        shrink(0.88);
        Object.assign(a, { x: b.x + side * b.w * 0.34, y: b.y - 26, z: b.z - 1 });
        break;
      case "beside":
        Object.assign(a, { x: b.x + side * (a.w + b.w) * 0.42, y: b.y, z: b.z });
        break;
      case "holding":
        shrink(Math.min(1, (b.h * 0.45) / a.h));
        Object.assign(a, { x: b.x + side * b.w * 0.36, y: b.y - b.h * 0.3, z: b.z + 1 });
        break;
    }
    done.add(id);
  };
  ids.forEach(place);

  // A tall stack is scaled down as a whole, around the floor.
  const top = Math.min(...[...nodes.values()].map((n) => n.y - n.h));
  const squeeze = top < 120 ? (GROUND - 120) / (GROUND - top) : 1;

  return unique.map((actor) => {
    const n = nodes.get(actor.id)!;
    const scale = Math.max(0.06, Math.min(4.9, n.scale * squeeze));
    const half = Math.min(170, (n.w * squeeze) / 2);
    const x = Math.round(Math.max(half, Math.min(360 - half, n.x)));
    let y = Math.round(Math.min(MAX_Y, GROUND - (GROUND - n.y) * squeeze));
    if (actor.action === "fly") y -= 80;
    if (actor.action === "jump") y -= 30;
    const rightSide = x > 180;
    return {
      ref: actor.id,
      x,
      y: Math.max(120, y),
      scale: +scale.toFixed(3),
      flip: rightSide && roots.length > 1,
      z: n.z,
      rot: actor.action === "shake" ? 6 : actor.action === "spin" ? 18 : 0,
      emotion: actor.mood,
      enter: actor.action === "enter" ? (rightSide ? "right" : "left") : "none",
      travel: actor.action === "move_to" ? (rightSide ? -50 : 50) : actor.action === "exit" ? (rightSide ? 90 : -90) : 0,
    };
  });
}
