import type { Asset, Part, Shape } from "../contracts";

/**
 * Hand-built people. Generated drawings are poor at humans, so every human is
 * assembled from this rig and then treated like any other asset: it sketches
 * in, blinks and speaks through the same code path.
 */
export interface RigOptions {
  id: string;
  name: string;
  kind: "adult" | "child";
  skin: string;
  hair: string;
  hairStyle: "short" | "braids" | "scarf";
  top: string;
  bottom: string;
  outfit: "shirt" | "kurta" | "vest";
  arm: "rest" | "wave" | "point" | "hold";
  gear?: { goggles?: boolean; gloves?: boolean; helmet?: string };
}

const MODEL = {
  adult: { w: 140, h: 250, cx: 70, headY: 42, r: 29, shoulder: 80, hip: 158, foot: 240, half: 25, limb: 15 },
  child: { w: 130, h: 190, cx: 65, headY: 48, r: 34, shoulder: 88, hip: 136, foot: 182, half: 22, limb: 13 },
} as const;

export function buildRig(o: RigOptions): Asset {
  const m = MODEL[o.kind];
  const { cx, headY, r, shoulder, hip, foot, half, limb } = m;
  const parts: Part[] = [];
  const add = (id: string, z: number, shapes: Shape[], motion: Part["motion"] = "idle", pivot: [number, number] = [0, 0], amp = 1) =>
    parts.push({ id, z, motion, pivot, amp, shapes });

  if (o.hairStyle === "braids") {
    const braid = (dir: 1 | -1): Shape[] => [0, 1, 2, 3].map((i) => ({
      t: "ellipse" as const,
      x: cx + dir * (r + 3 + i * 1.5),
      y: headY + 14 + i * 13,
      rx: 8 - i * 0.8,
      ry: 8.5,
      fill: o.hair,
    })).concat([{ t: "ellipse" as const, x: cx + dir * (r + 9), y: headY + 64, rx: 6, ry: 7, fill: "accent" }] as never);
    add("braid-l", 0, braid(-1), "sway", [cx - r, headY + 6], 1.6);
    add("braid-r", 0.1, braid(1), "sway", [cx + r, headY + 6], 1.6);
  }
  if (o.hairStyle === "scarf") {
    add("scarf-back", 0, [
      { t: "path", d: `M${cx - r - 6} ${headY - 6}C${cx - r - 14} ${headY + 40} ${cx - half - 12} ${shoulder + 26} ${cx - half - 6} ${shoulder + 40}L${cx + half + 6} ${shoulder + 40}C${cx + half + 12} ${shoulder + 26} ${cx + r + 14} ${headY + 40} ${cx + r + 6} ${headY - 6}Z`, fill: o.hair },
    ]);
  }

  const leg = (x: number): Shape[] => [
    { t: "rect", x: x - limb / 2 - 1, y: hip - 10, w: limb + 2, h: foot - hip + 4, r: 6, fill: o.bottom },
    { t: "path", d: `M${x - limb / 2 - 2} ${foot + 6}v-7q0 -5 6 -5h6q11 2 12 12Z`, fill: "ink" },
  ];
  add("leg-l", 1, leg(cx - half * 0.52));
  add("leg-r", 1.1, leg(cx + half * 0.52));

  const hand = (x: number, y: number): Shape => ({ t: "circle", x, y, r: limb * 0.56, fill: o.gear?.gloves ? "secondary" : o.skin });
  const armLen = o.kind === "adult" ? 58 : 40;
  const armShape = (x0: number, y0: number, x1: number, y1: number, bend: number): Shape[] => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const d = Math.hypot(dx, dy) || 1;
    const nx = (-dy / d) * (limb * 0.46);
    const ny = (dx / d) * (limb * 0.46);
    const mx = (x0 + x1) / 2 + bend;
    const my = (y0 + y1) / 2 + Math.abs(bend) * 0.4;
    const p = (n: number) => +n.toFixed(1);
    return [
      hand(x1, y1),
      {
        t: "path",
        d: `M${p(x0 + nx)} ${p(y0 + ny)}Q${p(mx + nx)} ${p(my + ny)} ${p(x1 + nx)} ${p(y1 + ny)}L${p(x1 - nx)} ${p(y1 - ny)}Q${p(mx - nx)} ${p(my - ny)} ${p(x0 - nx)} ${p(y0 - ny)}Z`,
        fill: o.top,
      },
    ];
  };
  const sl: [number, number] = [cx - half + 1, shoulder + 7];
  const sr: [number, number] = [cx + half - 1, shoulder + 7];
  add("arm-back", 2, armShape(sl[0], sl[1], sl[0] - 13, sl[1] + armLen, -5), "swing", sl, 0.35);

  const flare = o.outfit === "kurta" ? 13 : 3;
  const hem = o.outfit === "kurta" ? hip + (o.kind === "adult" ? 26 : 16) : hip + 3;
  const torso: Shape[] = [
    { t: "rect", x: cx - 7, y: headY + r - 6, w: 14, h: shoulder - headY - r + 14, r: 4, fill: o.skin },
    {
      t: "path",
      d: `M${cx - half + 6} ${shoulder - 3}Q${cx} ${shoulder + 9} ${cx + half - 6} ${shoulder - 3}Q${cx + half + 4} ${shoulder} ${cx + half + 2} ${shoulder + 16}L${cx + half + flare} ${hem}Q${cx} ${hem + 8} ${cx - half - flare} ${hem}L${cx - half - 2} ${shoulder + 16}Q${cx - half - 4} ${shoulder} ${cx - half + 6} ${shoulder - 3}Z`,
      fill: o.top,
    },
  ];
  if (o.outfit === "kurta") {
    torso.push({ t: "path", d: `M${cx - half - flare + 3} ${hem - 9}Q${cx} ${hem - 1} ${cx + half + flare - 3} ${hem - 9}`, stroke: "secondary", sw: 4 });
    torso.push({ t: "path", d: `M${cx} ${shoulder + 6}v20`, stroke: "secondary", sw: 3 });
  }
  if (o.outfit === "vest") {
    torso.push({ t: "path", d: `M${cx - half + 4} ${shoulder}L${cx - 8} ${shoulder + 12}V${hem + 4}H${cx - half - 3}L${cx - half - 1} ${shoulder + 10}Z`, fill: "accent" });
    torso.push({ t: "path", d: `M${cx + half - 4} ${shoulder}L${cx + 8} ${shoulder + 12}V${hem + 4}H${cx + half + 3}L${cx + half + 1} ${shoulder + 10}Z`, fill: "accent" });
    torso.push({ t: "path", d: `M${cx - half - 1} ${hip - 24}H${cx - 9}M${cx + 9} ${hip - 24}H${cx + half + 1}`, stroke: "light", sw: 6 });
  }
  add("torso", 3, torso);

  const head: Shape[] = [
    { t: "circle", x: cx - r + 1, y: headY + 4, r: 6, fill: o.skin },
    { t: "circle", x: cx + r - 1, y: headY + 4, r: 6, fill: o.skin },
    { t: "circle", x: cx, y: headY, r, fill: o.skin },
  ];
  add("head", 5, head);

  const top = headY - r;
  if (o.hairStyle === "scarf") {
    add("hair", 6, [
      { t: "path", d: `M${cx - r - 5} ${headY + 16}C${cx - r - 12} ${top - 12} ${cx + r + 12} ${top - 12} ${cx + r + 5} ${headY + 16}C${cx + r - 2} ${headY - 10} ${cx + 12} ${top + 12} ${cx} ${top + 12}C${cx - 12} ${top + 12} ${cx - r + 2} ${headY - 10} ${cx - r - 5} ${headY + 16}Z`, fill: o.hair },
    ]);
  } else {
    add("hair", 6, [
      { t: "path", d: `M${cx - r - 2} ${headY - 1}C${cx - r - 6} ${top - 14} ${cx + r + 6} ${top - 14} ${cx + r + 2} ${headY - 1}C${cx + r - 6} ${headY - 15} ${cx + 8} ${headY - 17} ${cx + 2} ${headY - 21}C${cx - 6} ${headY - 13} ${cx - r + 6} ${headY - 14} ${cx - r - 2} ${headY - 1}Z`, fill: o.hair },
    ]);
  }
  if (o.gear?.helmet) {
    add("helmet", 7, [
      { t: "path", d: `M${cx - r - 3} ${headY - 10}C${cx - r - 3} ${top - 20} ${cx + r + 3} ${top - 20} ${cx + r + 3} ${headY - 10}Z`, fill: o.gear.helmet },
      { t: "rect", x: cx - r - 7, y: headY - 14, w: r * 2 + 18, h: 8, r: 4, fill: o.gear.helmet },
    ]);
  }
  if (o.gear?.goggles) {
    add("goggles", 7.5, [
      { t: "path", d: `M${cx - r} ${headY + 1}H${cx - 22}M${cx + 22} ${headY + 1}H${cx + r}`, sw: 6 },
      { t: "rect", x: cx - 23, y: headY - 9, w: 46, h: 20, r: 9, stroke: "secondary", sw: 7 },
      { t: "rect", x: cx - 23, y: headY - 9, w: 46, h: 20, r: 9, sw: 2.2 },
    ]);
  }

  const reach: Record<RigOptions["arm"], [number, number, number]> = {
    rest: [13, armLen, 5],
    wave: [armLen * 0.55, -armLen * 0.78, 9],
    point: [armLen * 0.92, -armLen * 0.12, 0],
    hold: [armLen * 0.72, armLen * 0.36, 2],
  };
  const [ax, ay, bend] = reach[o.arm];
  add("arm-front", 8, armShape(sr[0], sr[1], sr[0] + ax, sr[1] + ay, bend), "swing", sr, o.arm === "wave" ? 1 : 0.3);

  return {
    id: o.id,
    name: o.name,
    w: m.w,
    h: m.h,
    parts,
    face: {
      part: "head",
      eyes: [
        { x: cx - 10, y: headY + 1, r: o.kind === "child" ? 5.4 : 4.6 },
        { x: cx + 12, y: headY + 1, r: o.kind === "child" ? 5.4 : 4.6 },
      ],
      mouth: { x: cx + 1, y: headY + r * 0.52, w: r * 0.62, kind: "mouth" },
      brows: true,
    },
    reviewed: true,
  };
}
