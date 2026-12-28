/**
 * Re-stages a scene for a frame other than 9:16. Scenes are authored on a tall
 * stage; a wider picture spreads the groups apart, a shorter one steps the whole
 * cast down so nobody's head is cut off. Pure and deterministic.
 */
import type { Placement, Story } from "../contracts";
import type { Frame } from "../format";
import type { AssetMap } from "./sketch";

const GROUND = 520;
const CENTRE = 180;
/** Figures closer than this belong together (a rider and a cycle) and move as one. */
const CLUSTER_GAP = 70;

export function composePlaces(places: Placement[], story: Story, assets: AssetMap, frame: Frame): Placement[] {
  if (frame.id === "9:16" || !places.length) return places;
  const spread = 1 + (Math.min(2, Math.max(1, frame.w / 360)) - 1) * 0.85;
  const size = (p: Placement) => {
    const id = story.entities.find((e) => e.id === p.ref)?.assetId;
    const a = id ? assets[id]?.asset : undefined;
    return a ? { w: a.w * p.scale, h: a.h * p.scale } : { w: 96, h: 122 };
  };

  // Single-linkage groups along x.
  const sorted = [...places].sort((a, b) => a.x - b.x);
  const groups: Placement[][] = [];
  for (const p of sorted) {
    const g = groups[groups.length - 1];
    if (g && p.x - g[g.length - 1].x <= CLUSTER_GAP) g.push(p);
    else groups.push([p]);
  }

  // Headroom: the tallest figure must stay below the top fifth of the frame.
  const top = Math.min(...places.map((p) => p.y - size(p).h));
  const limit = frame.top + frame.h * 0.2;
  const fit = top < limit ? Math.max(0.55, (GROUND - limit) / (GROUND - top)) : 1;

  const moved = new Map<Placement, Placement>();
  for (const group of groups) {
    const mid = group.reduce((n, p) => n + p.x, 0) / group.length;
    const newMid = CENTRE + (mid - CENTRE) * spread;
    for (const p of group) {
      const half = Math.min(frame.w / 2 - 18, (size(p).w * fit) / 2);
      const x = newMid + (p.x - mid) * fit;
      moved.set(p, {
        ...p,
        x: Math.max(CENTRE - frame.w / 2 + half + 18, Math.min(CENTRE + frame.w / 2 - half - 18, x)),
        y: GROUND - (GROUND - p.y) * fit,
        scale: p.scale * fit,
        travel: p.travel * spread,
      });
    }
  }
  return places.map((p) => moved.get(p)!);
}
