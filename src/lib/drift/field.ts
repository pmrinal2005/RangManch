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

/** Three depths of type: delicate accents, bridge letters, and huge soft watermarks. */
export type Tier = "tiny" | "medium" | "anchor";

/** Size range of each tier in CSS px. Compact is the phone layout. */
const SIZES: Record<Tier, { wide: [number, number]; compact: [number, number] }> = {
  tiny: { wide: [10, 15], compact: [9, 12] },
  medium: { wide: [18, 28], compact: [14, 20] },
  anchor: { wide: [52, 96], compact: [36, 60] },
};

/** How fast each layer rides the current. A layer moves as one, so its spacing lasts. */
export const DEPTH: Record<Tier, number> = { anchor: 0.45, tiny: 0.8, medium: 1 };

/** Letters wrap this far outside the screen, so the jump is never seen. Anchors need more room. */
export const MARGIN = 56;
export const marginOf = (tier: Tier, compact: boolean) => (tier === "anchor" && !compact ? 80 : MARGIN);

export interface Glyph {
  char: string;
  script: Script;
  tier: Tier;
  /** Where this size sits within its tier, 0 (smallest) to 1 (largest). */
  rank: number;
  /** The raw spot from the sequence; `compose` works from it, so a given window always looks the same. */
  su: number;
  sv: number;
  /** Resting place as a fraction of the field. */
  u: number;
  v: number;
  size: number;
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
  /** Fades a small letter while it passes under a larger one. */
  clear: number;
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
  /** How strongly the cursor is lighting it, 0 to 1. */
  heat: number;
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
export const glyphCount = (w: number, h: number) => Math.round(clamp((w * h) / (w < 600 ? 9_500 : 12_500), 30, 320) * 1.32);
export const emberCount = (w: number, h: number) => Math.round(clamp((w * h) / 40_000, 8, 70));

/**
 * The R2 low-discrepancy sequence: every prefix of it is evenly spread. The tier
 * follows the golden ratio, so every prefix also holds about 28% tiny, 54% medium
 * and 18% anchor letters.
 */
export function makeGlyph(i: number, compact: boolean): Glyph {
  const letter = LETTERS[(i * 11 + 3) % LETTERS.length];
  const mix = frac(0.5 + i * 0.6180339887498949);
  const tier: Tier = mix < 0.18 ? "anchor" : mix < 0.46 ? "tiny" : "medium";
  const anchor = tier === "anchor";
  const [lo, hi] = SIZES[tier][compact ? "compact" : "wide"];
  const size = Math.round(lo + hash(i, 1) * (hi - lo));
  const su = frac(0.5 + i * 0.7548776662466927 + (hash(i, 2) - 0.5) * 0.018);
  const sv = frac(0.5 + i * 0.5698402909980532 + (hash(i, 3) - 0.5) * 0.018);
  return {
    ...letter,
    tier,
    rank: (size - lo) / (hi - lo),
    su,
    sv,
    u: su,
    v: sv,
    size,
    rot: (hash(i, 4) - 0.5) * (anchor ? 0.36 : 0.5),
    swayX: anchor ? 3 + hash(i, 5) * 5 : 6 + hash(i, 5) * 10,
    swayY: anchor ? 3 + hash(i, 6) * 4 : 5 + hash(i, 6) * 9,
    rateX: (0.17 + hash(i, 7) * 0.2) * (anchor ? 0.6 : 1),
    rateY: (0.15 + hash(i, 8) * 0.2) * (anchor ? 0.6 : 1),
    phase: hash(i, 9) * Math.PI * 2,
    x: 0,
    y: 0,
    clear: 1,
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

/** The distance at which a smaller letter starts to sit under a larger one. */
export const yieldRadius = (a: number, b: number) => 0.45 * (a + b) + 6;

/** The shortest way between two points on a field whose edges wrap. */
const wrapped = (d: number, span: number) => d - Math.round(d / span) * span;

/**
 * Anti-clump pass. Anchors are pushed well apart from each other first; then the
 * medium and tiny letters spread among their own kind and settle into the open
 * pockets around whatever is larger.
 */
export function compose(glyphs: Glyph[], w: number, h: number, compact: boolean) {
  const placed: { g: Glyph; x: number; y: number }[] = [];
  for (const tier of ["anchor", "medium", "tiny"] as const) {
    const margin = marginOf(tier, compact);
    const fw = w + margin * 2;
    const fh = h + margin * 2;
    const layer = glyphs.filter((g) => g.tier === tier).map((g) => ({ g, x: g.su * fw, y: g.sv * fh }));
    const spread = Math.sqrt((fw * fh) / Math.max(1, layer.length)) * (tier === "anchor" ? 0.75 : 0.55);

    /** Moves `a` away from `b` by part of what they are short of `gap`. */
    const push = (a: (typeof layer)[number], b: (typeof layer)[number], gap: number, share: number) => {
      const dx = wrapped(a.x - b.x, fw);
      const dy = wrapped(a.y - b.y, fh);
      const d = Math.hypot(dx, dy);
      if (d >= gap) return;
      const k = ((gap - d) * share) / (d || 1);
      const mx = d ? dx * k : gap * share;
      const my = dy * k;
      a.x += mx;
      a.y += my;
      return { mx, my };
    };

    for (let pass = 0; pass < 24; pass++) {
      for (let i = 0; i < layer.length; i++) {
        const a = layer[i];
        for (let j = i + 1; j < layer.length; j++) {
          const b = layer[j];
          // Never closer than the two shapes need, however crowded the field is.
          const solid = 0.7 * (a.g.size + b.g.size) + (tier === "anchor" ? 24 : 6);
          const moved = push(a, b, Math.max(solid, spread), 0.35);
          if (moved) {
            b.x -= moved.mx;
            b.y -= moved.my;
          }
        }
        for (const big of placed) push(a, big, yieldRadius(a.g.size, big.g.size) + 8, 1);
      }
    }
    for (const spot of layer) {
      spot.g.u = frac(spot.x / fw);
      spot.g.v = frac(spot.y / fh);
    }
    placed.push(...layer);
  }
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
    heat: 0,
  };
}

/* ---------- the Rangmanch colours ---------- */

export type Rgb = readonly [number, number, number];
export type Hue = "saffron" | "marigold" | "sage" | "teal" | "indigo" | "rose";

/**
 * The one palette behind the hover field and the composer border. `glow` is for
 * dark surfaces (similar lightness, so no colour shouts); `ink` is the same hue,
 * deep enough to read on paper.
 */
export const RANGMANCH: Record<Hue, { glow: Rgb; ink: Rgb }> = {
  saffron: { glow: [255, 142, 62], ink: [172, 80, 22] },
  marigold: { glow: [244, 190, 76], ink: [146, 106, 18] },
  sage: { glow: [134, 202, 140], ink: [68, 114, 70] },
  teal: { glow: [50, 196, 190], ink: [18, 112, 108] },
  indigo: { glow: [140, 156, 255], ink: [68, 76, 164] },
  rose: { glow: [238, 122, 148], ink: [160, 58, 88] },
};

/**
 * Where each colour sits, as fractions of the viewport. They run round the edge
 * in hue order, so neighbours blend without passing through grey.
 */
export const HUE_STOPS: readonly { hue: Hue; u: number; v: number }[] = [
  { hue: "saffron", u: 0.04, v: 0.36 },
  { hue: "marigold", u: 0.28, v: 0.03 },
  { hue: "sage", u: 0.7, v: 0.05 },
  { hue: "teal", u: 0.97, v: 0.34 },
  { hue: "indigo", u: 0.82, v: 0.92 },
  { hue: "rose", u: 0.16, v: 0.9 },
];
/** Softens the middle of each stop. Smaller keeps the regions more distinct. */
export const HUE_SOFTNESS = 0.012;
/** The slow living drift of the whole field: reach (fraction of viewport) and period (seconds). */
export const HUE_DRIFT = { u: 0.05, v: 0.045, periodU: 47, periodV: 61 };

type Lab = [number, number, number];

const linear = (n: number) => {
  const x = n / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
};
const gamma = (x: number) => Math.round(clamp(x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055) * 255);

function toLab([r, g, b]: Rgb): Lab {
  const [x, y, z] = [linear(r), linear(g), linear(b)];
  const l = Math.cbrt(0.4122214708 * x + 0.5363325363 * y + 0.0514459929 * z);
  const m = Math.cbrt(0.2119034982 * x + 0.6806995451 * y + 0.1073969566 * z);
  const s = Math.cbrt(0.0883024619 * x + 0.2817188376 * y + 0.6299787005 * z);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

function fromLab([L, a, b]: Lab): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    gamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    gamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    gamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

const LABS = {
  glow: HUE_STOPS.map((s) => toLab(RANGMANCH[s.hue].glow)),
  ink: HUE_STOPS.map((s) => toLab(RANGMANCH[s.hue].ink)),
};

/**
 * The colour of the field at (u, v), `time` seconds in. Continuous everywhere:
 * every stop contributes, weighted by how near it is.
 */
export function hueAt(u: number, v: number, time: number, shade: keyof typeof LABS): Rgb {
  const x = u + Math.sin((time / HUE_DRIFT.periodU) * Math.PI * 2) * HUE_DRIFT.u;
  const y = v + Math.sin((time / HUE_DRIFT.periodV) * Math.PI * 2) * HUE_DRIFT.v;
  let total = 0;
  let L = 0;
  let a = 0;
  let b = 0;
  let chroma = 0;
  for (let i = 0; i < HUE_STOPS.length; i++) {
    const stop = HUE_STOPS[i];
    const k = 1 / ((x - stop.u) ** 2 + (y - stop.v) ** 2 + HUE_SOFTNESS) ** 2;
    const lab = LABS[shade][i];
    total += k;
    L += lab[0] * k;
    a += lab[1] * k;
    b += lab[2] * k;
    chroma += Math.hypot(lab[1], lab[2]) * k;
  }
  a /= total;
  b /= total;
  // Far-apart hues average towards grey, so give the blend some of its richness back.
  const now = Math.hypot(a, b);
  const rich = now > 0 ? Math.min(1.8, Math.max(1, (0.9 * chroma) / total / now)) : 1;
  return fromLab([L / total, a * rich, b * rich]);
}

export const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
