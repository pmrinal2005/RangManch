/**
 * The composer's travelling hairline: one outline round the selected tab and the
 * card body, lit by soft arcs of the Rangmanch palette. Geometry and painting
 * only; `ComposerBorder.tsx` measures the DOM and runs the loop.
 */
import { mixRgb, RANGMANCH, type Hue, type Rgb } from "./field";

/* ---------- tuning ---------- */

/** Seconds for the colours to travel once round. */
export const PERIOD = { calm: 18, listening: 13, drill: 30 };
export const LINE_WIDTH = 1;
/** Card radius, tab radius, inverse join radius and the small shoulder beside the strip (CSS px). */
const RADIUS = { card: 24, tab: 16, join: 12, shoulder: 10 };
/** The glow reaches this far past the card. */
export const BLEED = 12;

/**
 * Colour stops round the outline, `at` from 0 to 1. A stop with no hue is a
 * quiet gap. Warm arc: marigold, saffron, rose. Cool arc: teal, indigo, sage.
 */
const STOPS: { at: number; hue: Hue | null; light: number }[] = [
  { at: 0, hue: null, light: 0 },
  { at: 0.09, hue: "marigold", light: 0.85 },
  { at: 0.17, hue: "saffron", light: 1 },
  { at: 0.26, hue: "rose", light: 0.9 },
  { at: 0.37, hue: null, light: 0 },
  { at: 0.48, hue: null, light: 0 },
  { at: 0.58, hue: "teal", light: 0.95 },
  { at: 0.68, hue: "indigo", light: 1 },
  { at: 0.78, hue: "sage", light: 0.85 },
  { at: 0.89, hue: null, light: 0 },
  { at: 1, hue: null, light: 0 },
];
/** The hairline inside a quiet gap, on the dark stage and on paper. */
const QUIET: Record<"glow" | "ink", Rgb> = { glow: [62, 60, 68], ink: [216, 207, 195] };
/** How far the arcs lean to saffron and marigold while the mic is open. */
const WARMTH = 0.7;
/** How much colour the drill tab takes away. */
const DRILL_SOFTEN = 0.35;

/* ---------- geometry ---------- */

export interface Outline {
  /** Flat list of x, y pairs, clockwise and closed. */
  points: number[];
  /** Distance along the outline to each point, as a fraction of the whole. */
  at: number[];
}

export interface Shape {
  width: number;
  height: number;
  /** The selected tab's left and right edges, and where the tab strip ends. */
  tabLeft: number;
  tabRight: number;
  seam: number;
  /** The tab is flush with the card's left or right edge. */
  first: boolean;
  last: boolean;
}

export function outline({ width, height, tabLeft, tabRight, seam, first, last }: Shape): Outline {
  const points: number[] = [];
  const put = (x: number, y: number) => points.push(x, y);
  const line = (x: number, y: number) => {
    const fromX = points[points.length - 2];
    const fromY = points[points.length - 1];
    const steps = Math.max(1, Math.ceil(Math.hypot(x - fromX, y - fromY) / 6));
    for (let i = 1; i <= steps; i++) put(fromX + ((x - fromX) * i) / steps, fromY + ((y - fromY) * i) / steps);
  };
  /** Degrees, with 0 pointing right and 90 down. */
  const arc = (cx: number, cy: number, r: number, from: number, to: number) => {
    const steps = Math.max(4, Math.ceil((r * Math.abs(to - from) * Math.PI) / 180 / 3));
    for (let i = 0; i <= steps; i++) {
      const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
      const x = cx + r * Math.cos(a);
      const y = cy + r * Math.sin(a);
      if (i) put(x, y);
      else line(x, y);
    }
  };

  // Every run sits on the centre of its 1px line, just inside the fill it edges.
  const o = LINE_WIDTH / 2;
  const left = o;
  const top = o;
  const right = width - o;
  const bottom = height - o;
  const s = seam + o;
  const card = RADIUS.card - o;
  const tab = RADIUS.tab - o;
  const join = RADIUS.join + o;
  const shoulder = RADIUS.shoulder;

  put(left, bottom - card);
  if (first) {
    arc(left + card, top + card, card, 180, 270);
  } else {
    arc(left + shoulder, s + shoulder, shoulder, 180, 270);
    arc(tabLeft - RADIUS.join, seam - RADIUS.join, join, 90, 0);
    arc(tabLeft + o + tab, top + tab, tab, 180, 270);
  }
  if (last) {
    arc(right - card, top + card, card, 270, 360);
  } else {
    arc(tabRight - o - tab, top + tab, tab, 270, 360);
    arc(tabRight + RADIUS.join, seam - RADIUS.join, join, 180, 90);
    arc(right - shoulder, s + shoulder, shoulder, 270, 360);
  }
  arc(right - card, bottom - card, card, 0, 90);
  arc(left + card, bottom - card, card, 90, 180);

  const at = [0];
  for (let i = 2; i < points.length; i += 2) at.push(at[at.length - 1] + Math.hypot(points[i] - points[i - 2], points[i + 1] - points[i - 1]));
  const whole = at[at.length - 1] || 1;
  return { points, at: at.map((d) => d / whole) };
}

export function pathOf({ points }: Outline, offset = 0) {
  let d = `M${(points[0] + offset).toFixed(2)} ${(points[1] + offset).toFixed(2)}`;
  for (let i = 2; i < points.length; i += 2) d += `L${(points[i] + offset).toFixed(2)} ${(points[i + 1] + offset).toFixed(2)}`;
  return `${d}Z`;
}

/* ---------- colour ---------- */

export interface Ramp {
  colour: string[];
  /** How lit each step is, 0 in a quiet gap. */
  light: number[];
}

const RAMP_STEPS = 360;

/** The colours once round. `warm` is the live mic; `drill` is the calmer tab. */
export function ramp(shade: "glow" | "ink", warm: number, drill: number): Ramp {
  const stops = STOPS.map((stop, i) => {
    if (!stop.hue) return { at: stop.at, rgb: null, light: 0 };
    const amber = RANGMANCH[i % 2 ? "marigold" : "saffron"][shade];
    return { at: stop.at, rgb: mixRgb(RANGMANCH[stop.hue][shade], amber, WARMTH * warm), light: stop.light };
  });
  const colour: string[] = [];
  const light: number[] = [];
  let k = 0;
  for (let i = 0; i < RAMP_STEPS; i++) {
    const at = i / RAMP_STEPS;
    while (k < stops.length - 2 && at >= stops[k + 1].at) k++;
    const a = stops[k];
    const b = stops[k + 1];
    const t = (at - a.at) / (b.at - a.at);
    const soft = t * t * (3 - 2 * t);
    // A gap takes its neighbour's hue, so an arc fades out without changing colour.
    const from = a.rgb ?? b.rgb;
    const to = b.rgb ?? a.rgb;
    const lit = (a.light + (b.light - a.light) * soft) * (1 - DRILL_SOFTEN * drill);
    const rgb = from && to ? mixRgb(QUIET[shade], mixRgb(from, to, soft), lit) : QUIET[shade];
    colour.push(`rgb(${rgb.map(Math.round).join(",")})`);
    light.push(lit);
  }
  return { colour, light };
}

/* ---------- painting ---------- */

/** Calls `each` for every short segment with its step on the ramp. */
function segments({ points, at }: Outline, turn: number, each: (x1: number, y1: number, x2: number, y2: number, step: number) => void) {
  for (let i = 1; i < at.length; i++) {
    const s = (at[i - 1] + at[i]) / 2 - turn;
    const step = Math.floor((s - Math.floor(s)) * RAMP_STEPS) % RAMP_STEPS;
    each(points[2 * i - 2], points[2 * i - 1], points[2 * i], points[2 * i + 1], step);
  }
}

/** One crisp stroke, then coloured through itself, so no joint ever shows. */
export function paintLine(c: CanvasRenderingContext2D, shape: Outline, path: Path2D, colours: Ramp, turn: number) {
  c.globalCompositeOperation = "source-over";
  c.lineWidth = LINE_WIDTH;
  c.lineCap = "butt";
  c.strokeStyle = "#fff";
  c.stroke(path);
  c.globalCompositeOperation = "source-atop";
  c.lineWidth = 5;
  c.lineCap = "square";
  segments(shape, turn, (x1, y1, x2, y2, step) => {
    c.strokeStyle = colours.colour[step];
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
  });
  c.globalCompositeOperation = "source-over";
}

/** The lit stretches only; the canvas is blurred by CSS into a tight bloom. */
export function paintBloom(c: CanvasRenderingContext2D, shape: Outline, colours: Ramp, turn: number) {
  c.lineWidth = 4;
  c.lineCap = "butt";
  segments(shape, turn, (x1, y1, x2, y2, step) => {
    const lit = colours.light[step];
    if (lit < 0.08) return;
    c.globalAlpha = lit * lit;
    c.strokeStyle = colours.colour[step];
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
  });
  c.globalAlpha = 1;
}
