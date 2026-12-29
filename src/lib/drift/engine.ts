/**
 * Akshara Drift: the letters behind the whole app. One fixed canvas, one rAF
 * loop, pre-rendered sprites. It only listens to the window and never takes a
 * click, and it knows nothing about the story engine.
 */
import { charsOf, clamp, compose, DEPTH, emberCount, frac, glyphCount, hueAt, makeEmber, makeGlyph, MARGIN, marginOf, mixRgb, RANGMANCH, SCRIPTS, smooth, yieldRadius, type Ember, type Glyph, type Rgb, type Script, type Tier } from "./field";
import { driftSignals, onDriftSignal } from "./signals";

/** "night" is the dark stage. "day" is any paper page in Light Mode. "ink" is the drill's paper page in Dark Mode. */
type Tone = "night" | "day" | "ink";
type Kind = "rest" | "hot";

/**
 * `rest` alphas run from the smallest to the largest letter of a tier, and only
 * ever fall as letters grow: big shapes stay recessed watermarks. `hot` is the
 * most a letter wakes under the cursor. `day` has one hover colour; in Dark Mode
 * the hover colour comes from where the letter is (`hueAt` in field.ts).
 */
const PALETTE = {
  night: {
    rest: "226,190,148",
    restA: { tiny: [0.16, 0.145], medium: [0.135, 0.11], anchor: [0.085, 0.055] },
    hotA: { tiny: 0.8, medium: 0.8, anchor: 0.3 },
  },
  ink: {
    rest: "104,74,50",
    restA: { tiny: [0.13, 0.115], medium: [0.11, 0.085], anchor: [0.07, 0.045] },
    hotA: { tiny: 0.72, medium: 0.7, anchor: 0.24 },
  },
  /** Light Mode: a warm espresso letterpress ink, strong enough for thin strokes on cream. */
  day: {
    rest: "66,42,26",
    hot: "46,26,12",
    restA: { tiny: [0.24, 0.225], medium: [0.215, 0.19], anchor: [0.14, 0.11] },
    hotA: { tiny: 0.5, medium: 0.48, anchor: 0.28 },
  },
} as const;

/** How far hover colour settles towards the resting ink on the drill and during stories. */
const CALM_MUTE = 0.28;
/** While gathering, the share of the trip over which a letter turns from its own hue to amber. */
const AMBER_FROM = 0.12;
const AMBER_SPAN = 0.65;
const AMBER: { glow: Rgb; ink: Rgb } = { glow: [255, 156, 58], ink: RANGMANCH.saffron.ink };
/** Colour channels are rounded to this, so a sprite is re-tinted only on a visible change. */
const TINT_STEP = 6;

/** The least a letter keeps while it passes under a larger one. Zero lets it vanish. */
const OVERLAP_FLOOR: Record<Tone, number> = { night: 0, ink: 0, day: 0.65 };

/** How far a letter leans towards the cursor (px) and tips its head (rad). */
const LURE: Record<Tier, number> = { tiny: 16, medium: 22, anchor: 9 };
const LEAN: Record<Tier, number> = { tiny: 0.5, medium: 0.55, anchor: 0.16 };

/** Device pixels the canvas may hold: enough for 1:1 sharpness on phones and most retina laptops. */
const PIXEL_BUDGET = 8_500_000;
/** A device that cannot hold about 45 fps at full sharpness falls back to this density. */
const SLOW_DPR = 1.5;
const SLOW_FRAME_MS = 22;
const SAMPLE_FRAMES = 60;
/** The shared current, in px per second: up and a little to the right. */
const CURRENT_X = 4.2;
const CURRENT_Y = -2.8;

interface Sprite {
  image: HTMLCanvasElement;
  /** CSS pixels. */
  side: number;
}

/** One lit letter or ember in its current colour. */
interface Tint {
  image: HTMLCanvasElement;
  key: string;
}

const toStep = (n: number) => Math.min(255, Math.round(n / TINT_STEP) * TINT_STEP);
const rgbKey = (rgb: Rgb) => `${toStep(rgb[0])},${toStep(rgb[1])},${toStep(rgb[2])}`;

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
  cx: number;
  cy: number;
}

export function startDrift(canvas: HTMLCanvasElement): () => void {
  const c = canvas.getContext("2d");
  if (!c) return () => undefined;
  const root = document.documentElement;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");

  let w = 0;
  let h = 0;
  let dpr = 1;
  let compact = false;
  let composed = "";
  let dprCap = 3;
  let frames = 0;
  let spent = 0;
  let tone: Tone = "night";
  let reduced = false;
  const glyphs: Glyph[] = [];
  const embers: Ember[] = [];
  let shownGlyphs = 0;
  let shownEmbers = 0;

  const sprites = new Map<string, Sprite>();
  let emberSprite: HTMLCanvasElement | null = null;
  // Only the letters that are lit right now hold a tinted copy.
  const tints = new Map<Glyph, Tint>();
  const emberTints = new Map<string, HTMLCanvasElement>();
  /** Throws away everything pre-rendered. */
  const forget = () => {
    sprites.clear();
    tints.clear();
    emberTints.clear();
  };
  let families: Record<Script, string> = { deva: "sans-serif", taml: "sans-serif", beng: "sans-serif", latn: "Georgia, serif" };

  // How far the current has carried everything, as fractions of the field. Never
  // wrapped here: each layer scales it first, so wrapping early would make it jump.
  let flowU = 0;
  let flowV = 0;
  let clock = 0;
  let calm = driftSignals.calmRoute || driftSignals.drillTab ? 1 : 0;
  // The pull towards the mic: a critically damped value, so it starts and ends softly.
  let gather = 0;
  let gatherSpeed = 0;
  let box: Box | null = null;

  const pointer = { x: 0, y: 0, on: false };
  let touchTimer: ReturnType<typeof setTimeout> | undefined;
  let raf = 0;
  let last = 0;
  let alive = true;

  /* ---------- sprites ---------- */

  function sprite(g: Glyph, kind: Kind): Sprite {
    const key = `${tone}|${kind}|${g.char}|${g.size}`;
    const found = sprites.get(key);
    if (found) return found;
    const glow = tone === "night" && kind === "hot";
    // The halo stops growing with the letter, so a huge anchor never turns neon.
    const halo = Math.min(g.size, 30);
    const image = document.createElement("canvas");
    image.width = image.height = Math.ceil((g.size * 1.9 + (glow ? halo * 1.8 : 0)) * dpr);
    // Whole device pixels, so the sprite is copied 1:1 and stays crisp.
    const side = image.width / dpr;
    const s = image.getContext("2d") as CanvasRenderingContext2D;
    s.scale(dpr, dpr);
    s.textAlign = "center";
    s.textBaseline = "middle";
    s.font = `500 ${g.size}px ${families[g.script]}`;
    const mid = side / 2;
    // In Dark Mode the hot sprite is a white mask; `tinted` gives letter and halo one hue.
    const rgb = kind === "rest" ? PALETTE[tone].rest : tone === "day" ? PALETTE.day.hot : "255,255,255";
    if (glow) {
      // A halo like the one around the mic button, baked once.
      s.shadowColor = g.tier === "anchor" ? "rgba(255,255,255,0.6)" : "rgba(255,255,255,0.95)";
      s.shadowBlur = halo * 0.55 * dpr;
      s.fillStyle = "rgba(255,255,255,0.7)";
      s.fillText(g.char, mid, mid);
      s.shadowBlur = halo * 0.22 * dpr;
    } else if (tone === "day" || (tone === "ink" && kind === "rest")) {
      // Letterpress: a lit lower lip makes the ink look pressed into the paper.
      s.fillStyle = "rgba(255,255,255,0.95)";
      const lip = clamp(g.size * 0.05, 0.6, 1.8);
      s.fillText(g.char, mid + lip * 0.45, mid + lip);
    }
    s.fillStyle = `rgb(${rgb})`;
    s.fillText(g.char, mid, mid);
    const made = { image, side };
    sprites.set(key, made);
    return made;
  }

  /** Paints a white mask in one colour. Paper gets its letterpress lip put back underneath. */
  function tinted(g: Glyph, mask: Sprite, rgb: Rgb): HTMLCanvasElement {
    const colour = rgbKey(rgb);
    const key = `${tone}|${g.char}|${g.size}|${colour}`;
    let tint = tints.get(g);
    if (tint?.key === key) return tint.image;
    if (!tint) tints.set(g, (tint = { image: document.createElement("canvas"), key }));
    tint.key = key;
    const { image } = tint;
    // Setting the size also wipes the canvas and its state.
    image.width = image.height = mask.image.width;
    const s = image.getContext("2d") as CanvasRenderingContext2D;
    s.drawImage(mask.image, 0, 0);
    s.globalCompositeOperation = "source-in";
    s.fillStyle = `rgb(${colour})`;
    s.fillRect(0, 0, image.width, image.height);
    if (tone === "ink") {
      const lip = clamp(g.size * 0.05, 0.6, 1.8) * dpr;
      s.globalCompositeOperation = "destination-over";
      s.globalAlpha = 0.95;
      s.drawImage(mask.image, lip * 0.45, lip);
    }
    return image;
  }

  /** The colour a letter or ember takes at this spot, softened in calm places. */
  function localHue(x: number, y: number): Rgb {
    const shade = tone === "ink" ? "ink" : "glow";
    const hue = hueAt(x / w, y / h, clock, shade);
    if (calm < 0.01) return hue;
    const rest = PALETTE[tone].rest.split(",").map(Number) as [number, number, number];
    return mixRgb(hue, rest, CALM_MUTE * calm);
  }

  /** A spark in a local hue: the same shape as the amber one, with a pale core. */
  function hueEmber(rgb: Rgb): HTMLCanvasElement {
    const colour = rgbKey(rgb);
    const found = emberTints.get(colour);
    if (found) return found;
    const image = document.createElement("canvas");
    image.width = image.height = 48;
    const s = image.getContext("2d") as CanvasRenderingContext2D;
    const core = mixRgb(rgb, [255, 255, 255], 0.6).map(Math.round).join(",");
    const glow = s.createRadialGradient(24, 24, 0, 24, 24, 24);
    glow.addColorStop(0, `rgba(${core},1)`);
    glow.addColorStop(0.16, `rgba(${colour},0.95)`);
    glow.addColorStop(0.42, `rgba(${colour},0.22)`);
    glow.addColorStop(1, `rgba(${colour},0)`);
    s.fillStyle = glow;
    s.fillRect(0, 0, 48, 48);
    emberTints.set(colour, image);
    return image;
  }

  function ember(): HTMLCanvasElement {
    if (emberSprite) return emberSprite;
    const image = document.createElement("canvas");
    image.width = image.height = 48;
    const s = image.getContext("2d") as CanvasRenderingContext2D;
    const glow = s.createRadialGradient(24, 24, 0, 24, 24, 24);
    glow.addColorStop(0, "rgba(255,226,178,1)");
    glow.addColorStop(0.16, "rgba(255,170,82,0.95)");
    glow.addColorStop(0.42, "rgba(255,128,40,0.22)");
    glow.addColorStop(1, "rgba(255,120,30,0)");
    s.fillStyle = glow;
    s.fillRect(0, 0, 48, 48);
    emberSprite = image;
    return image;
  }

  /** The app's own self-hosted faces, so every script looks the same on every device. */
  async function loadFonts() {
    const styles = getComputedStyle(root);
    const face = (name: string) => styles.getPropertyValue(name).trim();
    const stack = (name: string, fallback: string) => [face(name), fallback].filter(Boolean).join(", ");
    families = {
      deva: stack("--font-deva", "sans-serif"),
      taml: stack("--font-taml", "sans-serif"),
      beng: stack("--font-beng", "sans-serif"),
      latn: "Georgia, 'Times New Roman', serif",
    };
    forget();
    try {
      await Promise.all(SCRIPTS.map((script) => document.fonts.load(`500 32px ${families[script]}`, charsOf(script))));
    } catch {
      // A missing font falls back to the system face.
    }
    if (!alive) return;
    forget();
    draw();
  }

  /* ---------- state ---------- */

  function resize() {
    const nextW = canvas.clientWidth;
    const nextH = canvas.clientHeight;
    if (!nextW || !nextH) return;
    const nextDpr = Math.max(1, Math.min(window.devicePixelRatio || 1, dprCap, Math.sqrt(PIXEL_BUDGET / (nextW * nextH))));
    if (nextDpr !== dpr) {
      forget();
      emberSprite = null;
    }
    w = nextW;
    h = nextH;
    dpr = nextDpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);

    if (w < 600 !== compact) {
      glyphs.length = 0;
      forget();
      composed = "";
    }
    compact = w < 600;
    shownGlyphs = glyphCount(w, h);
    shownEmbers = emberCount(w, h);
    while (glyphs.length < shownGlyphs) glyphs.push(makeGlyph(glyphs.length, compact));
    while (embers.length < shownEmbers) embers.push(makeEmber(embers.length));
    const shown = glyphs.slice(0, shownGlyphs);
    if (composed !== `${w}x${h}`) {
      composed = `${w}x${h}`;
      compose(shown, w, h, compact);
    }
    canvas.dataset.glyphs = String(shownGlyphs);
    canvas.dataset.tiers = (["tiny", "medium", "anchor"] as const).map((t) => shown.filter((g) => g.tier === t).length).join("/");
    place();
    draw();
  }

  function readTheme() {
    const theme = root.dataset.theme;
    // Storybook is always light. The drill's "paper" is used by both modes, so there the mode decides.
    tone = theme === "stage" || !theme ? "night" : theme === "storybook" || root.dataset.mode === "light" ? "day" : "ink";
    reduced = still.matches || root.dataset.motion === "reduce";
    canvas.dataset.tone = tone;
    canvas.dataset.still = String(reduced);
  }

  /** Where every letter rests right now: its spot, plus the current, plus its own sway. */
  function place() {
    const fw = w + MARGIN * 2;
    const fh = h + MARGIN * 2;
    for (let i = 0; i < shownGlyphs; i++) {
      const g = glyphs[i];
      const depth = DEPTH[g.tier];
      const margin = marginOf(g.tier, compact);
      g.x = frac(g.u + flowU * depth) * (w + margin * 2) - margin + (reduced ? 0 : Math.sin(clock * g.rateX + g.phase) * g.swayX);
      g.y = frac(g.v + flowV * depth) * (h + margin * 2) - margin + (reduced ? 0 : Math.cos(clock * g.rateY + g.phase) * g.swayY);
    }
    // Layers glide past one another, so a small letter fades while it is under a bigger one.
    for (let i = 0; i < shownGlyphs; i++) {
      const g = glyphs[i];
      g.clear = 1;
      if (g.tier === "anchor") continue;
      for (let j = 0; j < shownGlyphs; j++) {
        const big = glyphs[j];
        if (big.tier === "tiny" || big.tier === g.tier) continue;
        const reach = yieldRadius(g.size, big.size);
        const dx = g.x - big.x;
        const dy = g.y - big.y;
        if (Math.abs(dx) < reach && Math.abs(dy) < reach) g.clear = Math.min(g.clear, smooth((Math.hypot(dx, dy) / reach - 0.6) / 0.4));
      }
    }
    for (let i = 0; i < shownEmbers; i++) {
      const e = embers[i];
      // Nearer embers are larger and rise a little faster.
      const speed = 0.6 + e.depth * 1.3;
      e.x = frac(e.u + flowU * speed) * fw - MARGIN + (reduced ? 0 : Math.sin(clock * 0.31 + e.phase) * 14);
      e.y = frac(e.v + flowV * speed * 1.7) * fh - MARGIN;
    }
  }

  function findBox() {
    const card = document.getElementById("composer");
    if (!card) return;
    const r = card.getBoundingClientRect();
    if (!r.width) return;
    const m = document.getElementById("mic")?.getBoundingClientRect();
    box = {
      left: r.left,
      top: r.top,
      right: r.right,
      bottom: r.bottom,
      cx: m?.width ? m.left + m.width / 2 : r.left + r.width / 2,
      cy: m?.width ? m.top + m.height / 2 : r.top + r.height / 2,
    };
  }

  /**
   * Where a letter is on its curved way from (x, y) into the mic box, and how much
   * of it is still showing. It dissolves as it meets the border.
   */
  function path(x: number, y: number, p: number, trips: number, bulk = 0) {
    const b = box as Box;
    const dx = x - b.cx;
    const dy = y - b.cy;
    // The point where the straight line home crosses the border of the box.
    const tx = dx ? ((dx > 0 ? b.right : b.left) - b.cx) / dx : Infinity;
    const ty = dy ? ((dy > 0 ? b.bottom : b.top) - b.cy) / dy : Infinity;
    const t = Math.min(1, tx, ty) * 0.94;
    const ex = b.cx + dx * t;
    const ey = b.cy + dy * t;
    // One gentle bend, the same way round for everything: a curve, never a vortex.
    const mx = (x + ex) / 2 - (ey - y) * 0.26;
    const my = (y + ey) / 2 + (ex - x) * 0.26;
    const e = p * 0.3 + 0.7 * smooth(p);
    const q = 1 - e;
    const px = q * q * x + 2 * q * e * mx + e * e * ex;
    const py = q * q * y + 2 * q * e * my + e * e * ey;
    const outside = Math.hypot(Math.max(b.left - px, 0, px - b.right), Math.max(b.top - py, 0, py - b.bottom));
    const away = Math.hypot(px - b.cx, py - b.cy);
    return {
      x: px,
      y: py,
      // A letter that has arrived before fades back in at home.
      alpha: smooth(outside / (64 + bulk)) * (1 - smooth((p - 0.86) / 0.14)) * (trips ? smooth(p / 0.14) : 1),
      warmth: 0.45 + 0.55 * (1 - clamp(away / 620)),
    };
  }

  /** Seconds one trip takes: far letters get longer, so none of them rush. */
  const tripTime = (x: number, y: number) => clamp(Math.hypot(x - (box?.cx ?? 0), y - (box?.cy ?? 0)) / 70, 4.5, 11);

  function step(dt: number) {
    const calmTarget = driftSignals.calmRoute || driftSignals.drillTab ? 1 : 0;
    calm += (calmTarget - calm) * (1 - Math.exp(-dt * 2));

    const wanted = driftSignals.listening ? 1 : 0;
    if (wanted || gather > 0.001) findBox();
    const k = wanted ? 5 : 6;
    gatherSpeed += ((wanted && box ? 1 : 0) - gather) * k * dt - gatherSpeed * 2 * Math.sqrt(k) * dt;
    gather = clamp(gather + gatherSpeed * dt);
    if (!wanted && gather < 0.001) gather = gatherSpeed = 0;

    // Resting places hold still while letters are away, so no path ever jumps.
    const pace = (1 - 0.6 * calm) * (1 - smooth(gather * 1.6));
    clock += dt * pace;
    flowU += (CURRENT_X * dt * pace) / (w + MARGIN * 2);
    flowV += (CURRENT_Y * dt * pace) / (h + MARGIN * 2);
    place();

    const reach = clamp(Math.min(w, h) * 0.3, 130, 220);
    const soft = 1 - 0.55 * calm;
    for (let i = 0; i < shownGlyphs; i++) {
      const g = glyphs[i];
      const dx = pointer.x - (g.x + g.ox);
      const dy = pointer.y - (g.y + g.oy);
      const d = Math.hypot(dx, dy);
      const near = pointer.on && d < reach ? smooth(1 - d / reach) * soft * (1 - gather) : 0;
      g.heat += (near - g.heat) * (1 - Math.exp(-dt * (near > g.heat ? 7 : 2.4)));
      // A damped spring draws the letter a few pixels over and leans its head towards the warmth.
      const lure = near && d > 1 ? (Math.min(d * 0.4, LURE[g.tier]) * near) / d : 0;
      g.vx += ((dx * lure - g.ox) * 38 - g.vx * 11) * dt;
      g.vy += ((dy * lure - g.oy) * 38 - g.vy * 11) * dt;
      g.ox += g.vx * dt;
      g.oy += g.vy * dt;
      const lean = near ? clamp(dx / (reach * 0.45), -1, 1) * LEAN[g.tier] * Math.min(1, near * 1.6) : 0;
      g.vt += ((lean - g.tilt) * 34 - g.vt * 10) * dt;
      g.tilt += g.vt * dt;

      if (wanted && box) {
        g.p += dt / tripTime(g.x, g.y);
        if (g.p >= 1) {
          g.p -= 1;
          g.trips++;
        }
      } else if (!gather) g.p = g.trips = 0;
    }
    for (let i = 0; i < shownEmbers; i++) {
      const e = embers[i];
      const d = Math.hypot(pointer.x - e.x, pointer.y - e.y);
      const near = pointer.on && d < reach ? smooth(1 - d / reach) * soft * (1 - gather) : 0;
      e.heat += (near - e.heat) * (1 - Math.exp(-dt * (near > e.heat ? 7 : 2.4)));
      if (wanted && box) {
        e.p += dt / (tripTime(e.x, e.y) * (1.15 - e.depth * 0.35));
        if (e.p >= 1) {
          e.p -= 1;
          e.trips++;
        }
      } else if (!gather) e.p = e.trips = 0;
    }
    canvas.dataset.gather = gather.toFixed(2);
    canvas.dataset.calm = calm.toFixed(2);
  }

  /* ---------- paint ---------- */

  function draw() {
    if (!c || !w) return;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, canvas.width, canvas.height);
    const ink = PALETTE[tone];
    const g1 = box ? gather : 0;
    const floor = OVERLAP_FLOOR[tone];

    for (let i = 0; i < shownGlyphs; i++) {
      const g = glyphs[i];
      let x = g.x + g.ox;
      let y = g.y + g.oy;
      // Hovered and gathering letters are never hidden by the layering fade.
      const clear = floor + (1 - floor) * g.clear;
      let show = clear + (1 - clear) * Math.max(g.heat, g1);
      let warm = g.heat;
      let size = 1;
      if (g1 > 0.001) {
        const way = path(g.x, g.y, g.p, g.trips, Math.max(0, g.size - 28));
        x += (way.x - g.x) * g1;
        y += (way.y - g.y) * g1;
        show *= 1 + (way.alpha - 1) * g1;
        warm = Math.max(warm, way.warmth * g1 * 0.75);
        size = 1 - (g.tier === "anchor" ? 0.45 : 0.2) * g1 * smooth(g.p);
      }
      const margin = marginOf(g.tier, compact);
      if (show < 0.01 || x < -margin || y < -margin || x > w + margin || y > h + margin) continue;
      const angle = g.rot + (reduced ? 0 : Math.sin(clock * g.rateY * 0.7 + g.phase) * (g.tier === "anchor" ? 0.035 : 0.07)) + g.tilt;
      const cos = Math.cos(angle) * dpr * size;
      const sin = Math.sin(angle) * dpr * size;
      c.setTransform(cos, sin, -sin, cos, x * dpr, y * dpr);
      const [small, large] = ink.restA[g.tier];
      const restA = (small + (large - small) * g.rank) * (1 - warm) * show;
      if (restA > 0.004) {
        const s = sprite(g, "rest");
        c.globalAlpha = restA;
        c.drawImage(s.image, -s.side / 2, -s.side / 2, s.side, s.side);
      }
      if (warm > 0.008) {
        const s = sprite(g, "hot");
        let image = s.image;
        if (tone !== "day") {
          // Its own hue at home; on the way to the mic it warms into amber.
          let hue = localHue(g.x, g.y);
          if (g1 > 0.001) hue = mixRgb(hue, AMBER[tone === "ink" ? "ink" : "glow"], g1 * smooth((g.p - AMBER_FROM) / AMBER_SPAN));
          image = tinted(g, s, hue);
        }
        c.globalAlpha = ink.hotA[g.tier] * warm * show;
        c.drawImage(image, -s.side / 2, -s.side / 2, s.side, s.side);
      } else tints.delete(g);
    }

    // Embers belong to the dark stage. Paper stays clean.
    if (tone === "night") {
      const spark = ember();
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (let i = 0; i < shownEmbers; i++) {
        const e = embers[i];
        let x = e.x;
        let y = e.y;
        let show = 1;
        let warm = 0;
        if (g1 > 0.001) {
          const way = path(e.x, e.y, e.p, e.trips);
          x += (way.x - e.x) * g1;
          y += (way.y - e.y) * g1;
          show = 1 + (way.alpha - 1) * g1;
          warm = way.warmth * g1;
        }
        const flicker = reduced ? 0.8 : 0.72 + 0.28 * Math.sin(clock * (0.5 + e.depth) + e.phase);
        const side = (6 + e.depth * 7) * (1 + warm * 0.35);
        const alpha = clamp((0.2 + e.depth * 0.22 + warm * 0.3) * flicker * show);
        // Under the cursor the amber hands over to the local hue, and takes it back after.
        const lit = clamp(e.heat * 1.5);
        c.globalAlpha = alpha * (1 - lit);
        c.drawImage(spark, x - side / 2, y - side / 2, side, side);
        if (lit > 0.01) {
          c.globalAlpha = clamp(alpha * (1 + 0.35 * e.heat)) * lit;
          c.drawImage(hueEmber(localHue(e.x, e.y)), x - side / 2, y - side / 2, side, side);
        }
      }
    }
    c.globalAlpha = 1;
  }

  /* ---------- loop ---------- */

  function tick(now: number) {
    raf = requestAnimationFrame(tick);
    const gap = now - last;
    const dt = Math.min(0.05, gap / 1000);
    last = now;
    // Long gaps are stalls elsewhere in the page, not the cost of painting.
    if (dpr > SLOW_DPR && gap > 0 && gap < 250) {
      spent += gap;
      if (++frames === SAMPLE_FRAMES) {
        if (spent / frames > SLOW_FRAME_MS) {
          dprCap = SLOW_DPR;
          resize();
        }
        frames = spent = 0;
      }
    }
    if (dt <= 0) return;
    step(dt);
    draw();
  }

  /** Runs only when there is something to animate and someone to see it. */
  function run() {
    cancelAnimationFrame(raf);
    raf = 0;
    if (document.hidden) return;
    if (reduced) {
      // A serene still composition: no drift, lean or pull.
      gather = gatherSpeed = calm = 0;
      box = null;
      for (const g of glyphs) g.heat = g.ox = g.oy = g.vx = g.vy = g.tilt = g.vt = g.p = g.trips = 0;
      for (const e of embers) e.heat = e.p = e.trips = 0;
      canvas.dataset.gather = "0.00";
      place();
      draw();
      return;
    }
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }

  /* ---------- listeners ---------- */

  const move = (e: PointerEvent) => {
    clearTimeout(touchTimer);
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.on = true;
  };
  const leave = () => {
    pointer.on = false;
  };
  const out = (e: PointerEvent) => {
    if (!e.relatedTarget && e.pointerType === "mouse") leave();
  };
  // A finger leaves no hover behind, so its warmth fades shortly after it lifts.
  const lift = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") touchTimer = setTimeout(leave, 500);
  };
  const passive = { passive: true } as const;
  window.addEventListener("pointermove", move, passive);
  window.addEventListener("pointerdown", move, passive);
  window.addEventListener("pointerup", lift, passive);
  window.addEventListener("pointercancel", lift, passive);
  window.addEventListener("pointerout", out, passive);
  window.addEventListener("blur", leave);
  document.addEventListener("visibilitychange", run);

  const motionChanged = () => {
    const was = reduced;
    readTheme();
    if (was !== reduced) run();
    // Repaint at once, in the same frame as the new theme, so nothing flashes.
    draw();
  };
  still.addEventListener("change", motionChanged);
  const themes = new MutationObserver(motionChanged);
  themes.observe(root, { attributes: true, attributeFilter: ["data-theme", "data-motion"] });
  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  const offSignal = onDriftSignal(() => {
    canvas.dataset.listening = String(driftSignals.listening);
  });

  readTheme();
  resize();
  void loadFonts();
  run();

  return () => {
    alive = false;
    cancelAnimationFrame(raf);
    clearTimeout(touchTimer);
    themes.disconnect();
    forget();
    sizes.disconnect();
    offSignal();
    still.removeEventListener("change", motionChanged);
    document.removeEventListener("visibilitychange", run);
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerdown", move);
    window.removeEventListener("pointerup", lift);
    window.removeEventListener("pointercancel", lift);
    window.removeEventListener("pointerout", out);
    window.removeEventListener("blur", leave);
  };
}
