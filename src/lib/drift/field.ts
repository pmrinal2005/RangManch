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
  };
}
