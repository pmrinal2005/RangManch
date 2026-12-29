import type { Backdrop, Painting, Palette, Shape } from "../contracts";
import { roundRect } from "./layout";
import { shapeToPath } from "./sketch";

/** Static background layers, painted in a 360 x 640 world. Flat colour, thick lines. */
type Ctx = CanvasRenderingContext2D;
export const W = 360;
export const H = 640;
export const FLOOR = 470;

function mix(a: string, b: string, k: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - k) + ((pb >> s) & 255) * k);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

function poly(ctx: Ctx, d: string, fill: string | null, ink?: string, sw = 3) {
  const p = new Path2D(d);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill(p);
  }
  if (ink) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = sw;
    ctx.stroke(p);
  }
}
function box(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string, ink?: string, sw = 3) {
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (ink) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = sw;
    ctx.stroke();
  }
}
function disc(ctx: Ctx, x: number, y: number, r: number, fill: string, ink?: string, sw = 3) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (ink) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = sw;
    ctx.stroke();
  }
}
function ground(ctx: Ctx, p: Palette, y = 432) {
  ctx.fillStyle = p.ground;
  ctx.fillRect(0, y, W, H - y);
  ctx.fillStyle = mix(p.ground, p.ink, 0.14);
  ctx.fillRect(0, y + 96, W, H);
  ctx.strokeStyle = p.ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, y);
  ctx.lineTo(W, y);
  ctx.stroke();
}
function cloud(ctx: Ctx, x: number, y: number, s: number, fill: string) {
  poly(ctx, `M${x} ${y}q${2 * s} ${-16 * s} ${20 * s} ${-14 * s}q${8 * s} ${-18 * s} ${28 * s} ${-9 * s}q${20 * s} ${-7 * s} ${24 * s} ${10 * s}q${14 * s} ${2 * s} ${10 * s} ${13 * s}Z`, fill);
}
function bunting(ctx: Ctx, p: Palette, y: number) {
  ctx.strokeStyle = p.ink;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-5, y);
  ctx.quadraticCurveTo(180, y + 46, 365, y - 4);
  ctx.stroke();
  const colours = [p.accent, p.secondary, p.primary, p.light];
  for (let i = 0; i < 11; i++) {
    const k = (i + 0.5) / 11;
    const x = 365 * k;
    const yy = y + 4 * 23 * k * (1 - k);
    poly(ctx, `M${x - 11} ${yy}h22l-11 20Z`, colours[i % 4], p.ink, 2);
  }
}

const painters: Record<Backdrop, (ctx: Ctx, p: Palette) => void> = {
  stage(ctx, p) {
    ctx.fillStyle = "#1a141f";
    ctx.fillRect(0, 0, W, H);
    // back wall and floorboards
    ctx.fillStyle = "#251b2c";
    ctx.fillRect(40, 40, 280, 400);
    ctx.fillStyle = "#4a3040";
    ctx.fillRect(0, 440, W, 200);
    ctx.strokeStyle = "#392432";
    ctx.lineWidth = 2;
    for (let i = -5; i <= 5; i++) {
      ctx.beginPath();
      ctx.moveTo(180 + i * 40, 440);
      ctx.lineTo(180 + i * 82, 640);
      ctx.stroke();
    }
    // light cone and pool
    const cone = ctx.createLinearGradient(0, 0, 0, 520);
    cone.addColorStop(0, "rgba(255,214,150,0.34)");
    cone.addColorStop(1, "rgba(255,214,150,0.05)");
    poly(ctx, "M150 0H210L330 500H30Z", null);
    ctx.fillStyle = cone;
    ctx.fill(new Path2D("M150 0H210L332 505H28Z"));
    const pool = ctx.createRadialGradient(180, 505, 10, 180, 505, 165);
    pool.addColorStop(0, "rgba(255,222,170,0.62)");
    pool.addColorStop(1, "rgba(255,190,110,0)");
    ctx.save();
    ctx.translate(0, 505 * 0.72);
    ctx.scale(1, 0.28);
    ctx.fillStyle = pool;
    ctx.fillRect(0, 300, W, 420);
    ctx.restore();
    // side curtains
    const drape = (dir: 1 | -1) => {
      const x = dir === 1 ? 0 : W;
      const c = (n: number) => x + dir * n;
      poly(ctx, `M${c(0)} 0H${c(62)}C${c(50)} 160 ${c(56)} 330 ${c(38)} 560H${c(0)}Z`, "#8f2f3f");
      for (const n of [14, 30, 45]) poly(ctx, `M${c(n)} 0C${c(n - 5)} 180 ${c(n)} 330 ${c(n * 0.66)} 560`, null, "#6d2130", 4);
    };
    drape(1);
    drape(-1);
    poly(ctx, "M0 0H360V34Q330 58 300 34Q270 58 240 34Q210 58 180 34Q150 58 120 34Q90 58 60 34Q30 58 0 34Z", "#a33a4b", "#6d2130", 3);
    void p;
  },
  bazaar(ctx, p) {
    ctx.fillStyle = p.sky;
    ctx.fillRect(0, 0, W, H);
    disc(ctx, 286, 118, 38, mix(p.secondary, p.light, 0.3));
    poly(ctx, "M0 330Q80 250 160 316T360 288V440H0Z", mix(p.sky, p.primary, 0.28));
    poly(ctx, "M0 372Q90 322 190 366T360 348V440H0Z", mix(p.sky, p.primary, 0.45));
    // cycle shop
    box(ctx, 14, 236, 196, 198, 4, mix(p.light, p.secondary, 0.22), p.ink, 3.5);
    box(ctx, 34, 318, 88, 116, 4, mix(p.ink, p.primary, 0.35), p.ink);
    box(ctx, 140, 322, 52, 54, 4, mix(p.sky, p.primary, 0.3), p.ink);
    ctx.strokeStyle = p.ink;
    ctx.beginPath();
    ctx.moveTo(166, 322);
    ctx.lineTo(166, 376);
    ctx.stroke();
    // awning
    for (let i = 0; i < 7; i++) {
      const x = 4 + i * 31;
      poly(ctx, `M${x + 4} 268H${x + 31}L${x + 31} 300Q${x + 15.5} 318 ${x} 300Z`, i % 2 ? p.light : p.accent, p.ink, 2.5);
    }
    // sign: a wheel, so it needs no words
    box(ctx, 62, 196, 100, 50, 10, p.secondary, p.ink, 3.5);
    disc(ctx, 112, 221, 17, p.light, p.ink, 3);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 6;
      ctx.beginPath();
      ctx.moveTo(112 - Math.cos(a) * 17, 221 - Math.sin(a) * 17);
      ctx.lineTo(112 + Math.cos(a) * 17, 221 + Math.sin(a) * 17);
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    // neem tree
    box(ctx, 296, 330, 16, 106, 4, mix(p.ground, p.ink, 0.42), p.ink);
    for (const [x, y, r] of [[284, 318, 34], [328, 312, 38], [306, 282, 38]]) disc(ctx, x, y, r, mix(p.primary, p.secondary, 0.34), p.ink);
    for (const [x, y, r] of [[284, 318, 30], [328, 312, 34], [306, 286, 34]]) disc(ctx, x, y, r, mix(p.primary, p.secondary, 0.34));
    ground(ctx, p, 434);
    bunting(ctx, p, 76);
  },
  slope(ctx, p) {
    ctx.fillStyle = p.sky;
    ctx.fillRect(0, 0, W, H);
    disc(ctx, 78, 116, 34, mix(p.secondary, p.light, 0.3));
    cloud(ctx, 210, 120, 1.2, p.light);
    poly(ctx, "M0 300Q90 220 200 300T360 330V480H0Z", mix(p.sky, p.primary, 0.32));
    poly(ctx, "M-5 356L365 486V645H-5Z", p.ground, p.ink, 3.5);
    poly(ctx, "M-5 404L365 536V645H-5Z", mix(p.ground, p.ink, 0.14));
    poly(ctx, "M0 380L360 508", null, p.light, 4);
    // grass bank at the bottom
    poly(ctx, "M168 470q8 -22 16 0q8 -26 18 2q8 -24 18 4q9 -24 18 4q9 -24 18 6q9 -22 18 6q9 -24 20 8q9 -20 18 6q9 -18 18 8q10 -16 40 6V646H150Z", mix(p.primary, p.secondary, 0.4), p.ink, 3);
  },
  fair(ctx, p) {
    ctx.fillStyle = mix(p.sky, p.accent, 0.12);
    ctx.fillRect(0, 0, W, H);
    // big wheel
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = 5;
    poly(ctx, "M250 240L206 436M250 240L296 436", null, p.ink, 6);
    disc(ctx, 250, 236, 92, "rgba(255,255,255,0.28)", p.ink, 4);
    disc(ctx, 250, 236, 76, "rgba(255,255,255,0.1)", p.ink, 2);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(250, 236);
      ctx.lineTo(250 + Math.cos(a) * 92, 236 + Math.sin(a) * 92);
      ctx.lineWidth = 2.5;
      ctx.stroke();
      box(ctx, 239 + Math.cos(a) * 92, 230 + Math.sin(a) * 92, 22, 20, 7, [p.accent, p.secondary, p.primary, p.light][i % 4], p.ink, 2.5);
    }
    disc(ctx, 250, 236, 10, p.secondary, p.ink);
    // tent
    poly(ctx, "M14 330L92 232L170 330Z", p.accent, p.ink, 3.5);
    poly(ctx, "M66 330L92 232L118 330Z", p.light, p.ink, 2.5);
    box(ctx, 24, 330, 136, 106, 2, p.light, p.ink, 3.5);
    poly(ctx, "M68 436V376Q92 340 116 376V436Z", mix(p.ink, p.accent, 0.35), p.ink);
    poly(ctx, "M92 232v-26l24 9l-24 9", p.secondary, p.ink);
    ground(ctx, p, 434);
    bunting(ctx, p, 70);
  },
  rain(ctx, p) {
    const dusk = mix(p.sky, p.ink, 0.32);
    ctx.fillStyle = dusk;
    ctx.fillRect(0, 0, W, H);
    poly(ctx, "M0 340Q110 250 210 330T360 310V450H0Z", mix(p.sky, p.ink, 0.5));
    for (const [x, y, s] of [[-14, 128, 2], [118, 104, 2.4], [250, 136, 1.7]]) cloud(ctx, x, y, s, mix(p.sky, p.ink, 0.58));
    // one still bolt, never a flash
    poly(ctx, "M196 128l-20 48h18l-14 46l42 -62h-20l16 -32Z", p.secondary, p.ink, 2.5);
    // small house with a lit door
    box(ctx, 16, 318, 112, 118, 3, p.light, p.ink, 3.5);
    poly(ctx, "M2 322L72 254L142 322Z", p.accent, p.ink, 3.5);
    box(ctx, 54, 366, 38, 70, 3, p.secondary, p.ink);
    box(ctx, 98, 344, 22, 24, 3, p.secondary, p.ink, 2.5);
    ground(ctx, p, 434);
    ctx.fillStyle = mix(p.sky, p.light, 0.25);
    for (const [x, y, r] of [[92, 556, 46], [262, 590, 58], [292, 502, 34]]) {
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  home(ctx, p) {
    ctx.fillStyle = mix(p.light, p.secondary, 0.34);
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = mix(p.light, p.secondary, 0.5);
    for (let i = 0; i < 6; i++) ctx.fillRect(i * 64 + 8, 0, 26, 434);
    // window onto the storm
    box(ctx, 208, 200, 112, 118, 8, mix(p.sky, p.ink, 0.42), p.ink, 6);
    ctx.save();
    roundRect(ctx, 211, 203, 106, 112, 6);
    ctx.clip();
    ctx.strokeStyle = mix(p.sky, p.light, 0.5);
    ctx.lineWidth = 2;
    for (let i = 0; i < 16; i++) {
      ctx.beginPath();
      ctx.moveTo(206 + ((i * 37) % 118), 196 + ((i * 53) % 110));
      ctx.lineTo(200 + ((i * 37) % 118), 216 + ((i * 53) % 110));
      ctx.stroke();
    }
    ctx.restore();
    poly(ctx, "M264 200V318M208 258H320", null, p.ink, 4);
    // lamp
    poly(ctx, "M92 0V150", null, p.ink, 3);
    disc(ctx, 92, 196, 62, "rgba(255,236,170,0.35)");
    poly(ctx, "M58 186Q92 128 126 186Z", p.accent, p.ink, 3.5);
    disc(ctx, 92, 188, 9, p.secondary, p.ink, 2.5);
    // floor and rug
    ctx.fillStyle = mix(p.accent, p.ink, 0.38);
    ctx.fillRect(0, 434, W, 210);
    poly(ctx, "M0 434H360", null, p.ink, 3.5);
    ctx.beginPath();
    ctx.ellipse(180, 508, 158, 38, 0, 0, Math.PI * 2);
    ctx.fillStyle = p.primary;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(180, 508, 126, 27, 0, 0, Math.PI * 2);
    ctx.strokeStyle = p.secondary;
    ctx.lineWidth = 4;
    ctx.stroke();
  },
  rooftop(ctx, p) {
    ctx.fillStyle = p.sky;
    ctx.fillRect(0, 0, W, H);
    cloud(ctx, 26, 150, 1.25, p.light);
    cloud(ctx, 236, 92, 1, p.light);
    // old city
    const roofs = [mix(p.sky, p.accent, 0.3), mix(p.sky, p.ground, 0.55), mix(p.sky, p.accent, 0.42)];
    [[0, 316, 62], [58, 288, 54], [110, 330, 70], [178, 300, 58], [234, 326, 60], [292, 280, 70]].forEach(([x, y, w], i) => {
      ctx.fillStyle = roofs[i % 3];
      ctx.fillRect(x, y, w, 200);
      ctx.fillStyle = mix(p.sky, p.ink, 0.36);
      for (let k = 0; k < 3; k++) ctx.fillRect(x + 12, y + 18 + k * 32, 11, 15);
      for (let k = 0; k < 3; k++) ctx.fillRect(x + 34, y + 18 + k * 32, 11, 15);
    });
    poly(ctx, "M58 288q27 -44 54 0Z", roofs[1]);
    // electric pole and wires
    box(ctx, 320, 118, 11, 330, 2, mix(p.ground, p.ink, 0.5), p.ink);
    box(ctx, 290, 138, 70, 9, 2, mix(p.ground, p.ink, 0.5), p.ink);
    for (const x of [300, 346]) disc(ctx, x, 134, 5, p.light, p.ink, 2.5);
    poly(ctx, "M-5 176Q150 224 300 134", null, p.ink, 3);
    poly(ctx, "M-5 198Q160 244 346 134", null, p.ink, 3);
    // parapet
    ground(ctx, p, 434);
    ctx.fillStyle = mix(p.ground, p.light, 0.35);
    ctx.fillRect(0, 398, W, 38);
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = 3;
    ctx.strokeRect(-4, 398, W + 8, 38);
    for (let x = 14; x < W; x += 36) poly(ctx, `M${x} 432v-14q9 -13 18 0v14Z`, mix(p.ground, p.ink, 0.3), p.ink, 2);
  },
  workshop(ctx, p) {
    ctx.fillStyle = p.sky;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = mix(p.sky, p.primary, 0.2);
    ctx.fillRect(0, 300, W, 140);
    for (const x of [30, 206]) {
      box(ctx, x, 110, 124, 86, 4, mix(p.sky, p.light, 0.65), p.ink, 4);
      poly(ctx, `M${x + 62} 110v86M${x} 153h124`, null, p.ink, 3);
    }
    poly(ctx, "M0 66H360", null, mix(p.ink, p.sky, 0.3), 12);
    for (const x of [90, 270]) {
      poly(ctx, `M${x} 72v18`, null, p.ink, 3);
      poly(ctx, `M${x - 24} 106Q${x} 78 ${x + 24} 106Z`, p.secondary, p.ink, 3);
    }
    // shelves
    box(ctx, 14, 262, 122, 172, 3, mix(p.primary, p.ink, 0.3), p.ink, 3.5);
    for (const y of [316, 372]) poly(ctx, `M14 ${y}h122`, null, p.ink, 3.5);
    const bins = [p.accent, p.secondary, p.light, p.primary];
    for (let i = 0; i < 6; i++) box(ctx, 24 + (i % 3) * 36, 286 + Math.floor(i / 3) * 56, 28, 28, 4, bins[i % 4], p.ink, 2.5);
    // bay marker: four bars, no words needed
    box(ctx, 228, 236, 86, 56, 8, p.light, p.ink, 3.5);
    ctx.fillStyle = p.ink;
    for (let i = 0; i < 4; i++) ctx.fillRect(244 + i * 15, 250, 8, 28);
    ground(ctx, p, 434);
    // hazard line on the floor
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 440, W, 13);
    ctx.clip();
    ctx.fillStyle = p.secondary;
    ctx.fillRect(0, 440, W, 13);
    ctx.fillStyle = p.ink;
    for (let x = -20; x < W; x += 28) ctx.fill(new Path2D(`M${x} 455l12 -17h12l-12 17Z`));
    ctx.restore();
  },
};

const cache = new Map<string, HTMLCanvasElement>();
const paletteKey = new WeakMap<Palette, string>();

/** The painted layer for a backdrop, cached per palette and size. */
export function backdropLayer(kind: Backdrop, palette: Palette, pxWidth: number): HTMLCanvasElement {
  let pk = paletteKey.get(palette);
  if (!pk) paletteKey.set(palette, (pk = Object.values(palette).join("")));
  const w = Math.max(90, Math.ceil(pxWidth / 90) * 90);
  const key = `${kind}|${pk}|${w}`;
  const hit = cache.get(key);
  // A browser may throw away a canvas's pixels while a tab is idle. Never hand out a blank layer.
  if (hit && !hit.getContext("2d")?.isContextLost?.()) return hit;
  cache.delete(key);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = Math.round((w * H) / W);
  // Kept in ordinary memory, not on the GPU, so an idle-time GPU reset cannot empty it.
  const ctx = c.getContext("2d", { willReadFrequently: true });
  const forget = () => {
    if (cache.get(key) === c) cache.delete(key);
  };
  c.addEventListener("contextlost", forget);
  c.addEventListener("contextrestored", forget);
  if (ctx) {
    ctx.scale(w / W, w / W);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    painters[kind](ctx, palette);
  }
  if (cache.size >= 24) cache.delete(cache.keys().next().value as string);
  cache.set(key, c);
  return c;
}

/** Forgets every painted layer, so the next picture paints them afresh. */
export function dropBackdrops() {
  cache.clear();
  painted.clear();
}

/* ---------- story-matched paintings ---------- */

const painted = new Map<string, HTMLCanvasElement>();
const paintingSerial = new WeakMap<Painting, number>();
let serial = 0;

function paintShapes(ctx: Ctx, shapes: Shape[], palette: Palette) {
  for (const s of shapes) {
    const path = new Path2D(shapeToPath(s));
    const filled = s.fill && s.fill !== "none";
    if (filled) {
      ctx.fillStyle = s.fill as string;
      ctx.fill(path);
    }
    // Soft outlines: a darker edge of the same colour, so the backdrop never competes with the cast.
    ctx.strokeStyle = s.stroke && s.stroke !== "ink" ? s.stroke : filled ? mix(s.fill as string, palette.ink, 0.35) : palette.ink;
    ctx.lineWidth = s.sw ?? 1.6;
    ctx.stroke(path);
  }
}

/**
 * The whole painting over any span of the stage: sky, hazed landmarks, then a
 * floor band from the horizon down. Past its own 360 units the landmarks are
 * mirrored, as posters already do; the sun or moon and the floor details appear
 * only once.
 */
function paintPainting(ctx: Ctx, q: Painting, palette: Palette, left: number, width: number) {
  const tiles = (shapes: Shape[]) => {
    for (let i = Math.floor(left / W); i <= Math.floor((left + width) / W); i++) {
      ctx.save();
      ctx.translate(i * W, 0);
      if (i % 2) {
        ctx.translate(W, 0);
        ctx.scale(-1, 1);
      }
      ctx.beginPath();
      ctx.rect(-0.5, -10, W + 1, H + 20);
      ctx.clip();
      paintShapes(ctx, shapes, palette);
      ctx.restore();
    }
  };
  const haze = (alpha: number, y: number, h: number) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = q.sky;
    ctx.fillRect(left, y, width, h);
    ctx.restore();
  };
  ctx.fillStyle = q.sky;
  ctx.fillRect(left, 0, width, H);
  paintShapes(ctx, q.celestial, palette);
  tiles(q.far);
  haze(0.24, 0, q.horizon);
  tiles(q.mid);
  haze(0.18, 0, q.horizon);
  ctx.fillStyle = q.ground;
  ctx.fillRect(left, q.horizon, width, H - q.horizon);
  ctx.fillStyle = mix(q.ground, palette.ink, 0.12);
  ctx.fillRect(left, q.horizon + 100, width, H - q.horizon - 100);
  ctx.strokeStyle = mix(q.ground, palette.ink, 0.45);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(left, q.horizon);
  ctx.lineTo(left + width, q.horizon);
  ctx.stroke();
  // Paths and ponds are one of a kind: mirrored, one lane would become three.
  paintShapes(ctx, q.floor, palette);
  haze(0.1, q.horizon, H - q.horizon);
}

export function paintingLayer(q: Painting, palette: Palette, left: number, width: number, pxPerUnit: number): HTMLCanvasElement {
  let n = paintingSerial.get(q);
  if (!n) paintingSerial.set(q, (n = ++serial));
  const k = Math.min(3, Math.max(0.25, Math.ceil(pxPerUnit * 4) / 4));
  const key = `${n}|${palette.ink}|${Math.round(left)}|${Math.round(width)}|${k}`;
  const hit = painted.get(key);
  if (hit && !hit.getContext("2d")?.isContextLost?.()) return hit;
  painted.delete(key);
  const c = document.createElement("canvas");
  c.width = Math.ceil(width * k);
  c.height = Math.ceil(H * k);
  const ctx = c.getContext("2d", { willReadFrequently: true });
  const forget = () => {
    if (painted.get(key) === c) painted.delete(key);
  };
  c.addEventListener("contextlost", forget);
  c.addEventListener("contextrestored", forget);
  if (ctx) {
    ctx.setTransform(k, 0, 0, k, -left * k, 0);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    paintPainting(ctx, q, palette, left, width);
  }
  // These can be large (wide frames), so only a handful are held.
  if (painted.size >= 8) painted.delete(painted.keys().next().value as string);
  painted.set(key, c);
  return c;
}

export function drawRain(ctx: Ctx, tMs: number, palette: Palette) {
  ctx.save();
  ctx.strokeStyle = palette.light;
  ctx.globalAlpha = 0.34;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 46; i++) {
    const x = (i * 83) % 380;
    const y = ((i * 131 + tMs * (0.5 + (i % 5) * 0.05)) % 700) - 40;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 6, y + 20);
  }
  ctx.stroke();
  ctx.restore();
}

/** The theatre painted natively at any width: the curtains belong at the edges, so it cannot be tiled. */
function paintWideStage(ctx: Ctx, left: number, width: number) {
  const right = left + width;
  ctx.fillStyle = "#1a141f";
  ctx.fillRect(left, 0, width, H);
  ctx.fillStyle = "#251b2c";
  ctx.fillRect(left + 40, 40, width - 80, 400);
  ctx.fillStyle = "#4a3040";
  ctx.fillRect(left, 440, width, H - 440);
  ctx.strokeStyle = "#392432";
  ctx.lineWidth = 2;
  for (let i = -10; i <= 10; i++) {
    ctx.beginPath();
    ctx.moveTo(180 + i * 40, 440);
    ctx.lineTo(180 + i * 82, H);
    ctx.stroke();
  }
  const cone = ctx.createLinearGradient(0, 0, 0, 520);
  cone.addColorStop(0, "rgba(255,214,150,0.34)");
  cone.addColorStop(1, "rgba(255,214,150,0.05)");
  ctx.fillStyle = cone;
  ctx.fill(new Path2D("M150 0H210L332 505H28Z"));
  ctx.save();
  ctx.translate(180, 505);
  ctx.scale(1, 0.28);
  const pool = ctx.createRadialGradient(0, 0, 10, 0, 0, width * 0.34);
  pool.addColorStop(0, "rgba(255,222,170,0.62)");
  pool.addColorStop(1, "rgba(255,190,110,0)");
  ctx.fillStyle = pool;
  ctx.beginPath();
  ctx.arc(0, 0, width * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  for (const dir of [1, -1] as const) {
    const x = dir === 1 ? left : right;
    const c = (n: number) => x + dir * n;
    poly(ctx, `M${c(0)} 0H${c(62)}C${c(50)} 160 ${c(56)} 330 ${c(38)} ${H}H${c(0)}Z`, "#8f2f3f");
    for (const n of [14, 30, 45]) poly(ctx, `M${c(n)} 0C${c(n - 5)} 180 ${c(n)} 330 ${c(n * 0.66)} ${H}`, null, "#6d2130", 4);
  }
}

/**
 * Scenery for a frame wider than the tall stage: the middle is the original
 * painting and it is mirrored outwards, so the street or the hills carry on.
 * `frameTop` places the stage theatre's valance at the top of the picture.
 */
export function paintScenery(ctx: Ctx, kind: Backdrop, palette: Palette, left: number, width: number, frameTop: number, pxPerUnit: number, rainMs: number) {
  if (kind === "stage") {
    paintWideStage(ctx, left, width);
    for (let x = left; x < left + width; x += 60) poly(ctx, `M${x} ${frameTop - 40}h60v66q-30 24 -60 0Z`, "#a33a4b", "#6d2130", 3);
    return;
  }
  const layer = backdropLayer(kind, palette, W * pxPerUnit);
  for (let i = Math.floor(left / W); i <= Math.floor((left + width) / W); i++) {
    ctx.save();
    ctx.translate(i * W, 0);
    if (i % 2) {
      ctx.translate(W, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(layer, 0, 0, W + 0.6, H);
    ctx.drawImage(layer, 0, layer.height - 3, layer.width, 2, 0, H - 2, W + 0.6, 50);
    if (kind === "rain") drawRain(ctx, rainMs, palette);
    ctx.restore();
  }
}
