/** The composition of Akshara Drift: which letters, how many, and where they rest. No DOM here. */

export type Script = "deva" | "taml" | "beng" | "latn";

const POOL: Record<Script, string[]> = {
  deva: ["अ", "क", "म", "त", "र", "प", "ल", "स", "न"],
  taml: ["அ", "க", "ழ", "ம", "ப", "த", "வ"],
  beng: ["অ", "ক", "ম", "ল", "র", "প", "ত"],
  latn: ["A", "E", "S", "M", "R", "K"],
};

export const SCRIPTS = Object.keys(POOL) as Script[];
export const charsOf = (script: Script) => POOL[script].join("");

const LETTERS = SCRIPTS.flatMap((script) => POOL[script].map((char) => ({ char, script })));

export interface Glyph {
  char: string;
  script: Script;
  /** Resting place as a fraction of the field, so a resize never reshuffles. */
  u: number;
  v: number;
  size: number;
  anchor: boolean;
  rot: number;
  /** Personal sway on top of the shared current. */
  swayX: number;
  swayY: number;
  rateX: number;
  rateY: number;
  phase: number;
  /* live state */
  x: number;
  y: number;
  heat: number;
  ox: number;
  oy: number;
  vx: number;
  vy: number;
  tilt: number;
  vt: number;
  /** Progress along the path to the mic, and how many times it has arrived. */
  p: number;
  trips: number;
}

export interface Ember {
  u: number;
  v: number;
  depth: number;
  phase: number;
  x: number;
  y: number;
  p: number;
  trips: number;
}

export const frac = (n: number) => n - Math.floor(n);
export const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
export const smooth = (n: number) => {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
};

/** A repeatable pseudo-random number in [0, 1). */
const hash = (i: number, salt: number) => frac(Math.sin(i * 127.1 + salt * 311.7) * 43758.5453);

/** Glyph and ember counts follow the viewport area: airy on phones, full on wide screens. */
export const glyphCount = (w: number, h: number) => Math.round(clamp((w * h) / (w < 600 ? 9_500 : 12_500), 30, 320));
export const emberCount = (w: number, h: number) => Math.round(clamp((w * h) / 26_000, 12, 110));

/**
 * The R2 low-discrepancy sequence: every prefix of it is evenly spread, so the
 * count can grow or shrink with the window without leaving clumps or holes.
 */
export function makeGlyph(i: number, scale: number): Glyph {
  const letter = LETTERS[(i * 11 + 3) % LETTERS.length];
  const anchor = i % 7 === 3;
  const size = (anchor ? 42 + hash(i, 1) * 16 : 19 + hash(i, 1) * 12) * scale;
  return {
    ...letter,
    u: frac(0.5 + i * 0.7548776662466927 + (hash(i, 2) - 0.5) * 0.018),
    v: frac(0.5 + i * 0.5698402909980532 + (hash(i, 3) - 0.5) * 0.018),
    size: Math.round(size / 3) * 3,
    anchor,
    rot: (hash(i, 4) - 0.5) * 0.5,
    swayX: 6 + hash(i, 5) * 10,
    swayY: 5 + hash(i, 6) * 9,
    rateX: 0.17 + hash(i, 7) * 0.2,
    rateY: 0.15 + hash(i, 8) * 0.2,
    phase: hash(i, 9) * Math.PI * 2,
    x: 0,
    y: 0,
    heat: 0,
    ox: 0,
    oy: 0,
    vx: 0,
    vy: 0,
    tilt: 0,
    vt: 0,
    p: 0,
    trips: 0,
  };
}

export function makeEmber(i: number): Ember {
  return {
    u: frac(0.21 + i * 0.7548776662466927),
    v: frac(0.77 + i * 0.5698402909980532),
    depth: hash(i, 11),
    phase: hash(i, 12) * Math.PI * 2,
    x: 0,
    y: 0,
    p: 0,
    trips: 0,
  };
}
