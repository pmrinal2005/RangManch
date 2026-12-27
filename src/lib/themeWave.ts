"use client";
import { THEME_BG, type Mode } from "./theme";

/**
 * The theme change as a slow wave from the toggle button.
 *
 * With View Transitions the new theme is revealed live: the new page is clipped
 * to a wavy circle that grows, and a canvas above it paints the soft ribbons and
 * stardust. Without them, the canvas washes the new paper colour across, the
 * theme changes underneath, and the wash dissolves. Neither path touches app
 * state, and the page stays clickable throughout.
 */

const DELAY = 200;
const SWEEP = 2000;
const TAIL = 400;
const START_RADIUS = 22; // the button itself is inside the wave from the first frame
const MAX_SWELL = 58;
const POINTS = 180;
const KEYFRAMES = 60;

const sine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;
const clamp = (v: number) => Math.min(1, Math.max(0, v));

interface Ribbon {
  lag: number;
  phase: number;
  rgb: string;
}
const RIBBONS: Record<Mode, Ribbon[]> = {
  // Nightfall: twilight indigo and moonlit violet.
  dark: [
    { lag: 0, phase: 0, rgb: "99,102,241" },
    { lag: 40, phase: 1.9, rgb: "139,116,246" },
    { lag: 90, phase: 4.1, rgb: "180,165,252" },
  ],
  // Sunrise: golden amber and pastel peach.
  light: [
    { lag: 0, phase: 0, rgb: "251,191,86" },
    { lag: 40, phase: 1.9, rgb: "253,186,148" },
    { lag: 90, phase: 4.1, rgb: "249,158,92" },
  ],
};

interface Point {
  x: number;
  y: number;
}
interface Mote extends Point {
  born: number;
  life: number;
  size: number;
  dx: number;
  dy: number;
}

interface Geometry {
  x: number;
  y: number;
  /** Far enough that the lowest trough still clears the farthest corner. */
  max: number;
}

const radiusAt = (g: Geometry, ms: number) => START_RADIUS + (g.max - START_RADIUS) * sine(clamp(ms / SWEEP));

/** A closed outline of three drifting sine waves around the growing circle. */
function outline(g: Geometry, ms: number, phase = 0, lag = 0): Point[] {
  const base = radiusAt(g, ms);
  const r = base - lag * Math.min(1, base / 240);
  const swell = Math.min(MAX_SWELL, Math.max(0, r) * 0.13);
  const s = ms / 1000;
  return Array.from({ length: POINTS }, (_, i) => {
    const a = (i / POINTS) * Math.PI * 2;
    const wave = 0.55 * Math.sin(3 * a + 2.1 * s + phase) + 0.3 * Math.sin(5 * a - 2.7 * s + phase * 1.7) + 0.15 * Math.sin(8 * a + 3.4 * s + phase * 0.6);
    const d = Math.max(0, r + swell * wave);
    return { x: g.x + d * Math.cos(a), y: g.y + d * Math.sin(a) };
  });
}

function trace(c: CanvasRenderingContext2D, pts: Point[]) {
  c.beginPath();
  pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
  c.closePath();
}

/** Wide faint strokes under narrow stronger ones: a feathered edge without canvas filters. */
function feather(c: CanvasRenderingContext2D, rgb: string, passes: [width: number, alpha: number][]) {
  for (const [width, alpha] of passes) {
    c.lineWidth = width;
    c.strokeStyle = `rgba(${rgb},${alpha})`;
    c.stroke();
  }
}

const rgbOf = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(",");

/** 22 pinpoints, each lighting as the wave edge passes and gone before the tail ends. */
function makeMotes(g: Geometry, w: number, h: number): Mote[] {
  return Array.from({ length: 22 }, (_, i) => {
    // Golden-ratio spacing keeps them scattered without clumps.
    const x = w * ((0.11 + i * 0.618034) % 1);
    const y = h * ((0.07 + i * 0.381966 + i / 97) % 1);
    const reach = clamp((Math.hypot(x - g.x, y - g.y) - START_RADIUS) / (g.max - START_RADIUS));
    const born = (Math.acos(1 - 2 * reach) / Math.PI) * SWEEP; // inverse of the sine ease
    const life = Math.min(SWEEP + TAIL - born, 520 + Math.random() * 320);
    return { x, y, born, life, size: 0.8 + Math.random() * 1.1, dx: (Math.random() - 0.5) * 16, dy: -4 - Math.random() * 12 };
  });
}

function drawMotes(c: CanvasRenderingContext2D, motes: Mote[], ms: number) {
  for (const m of motes) {
    const age = (ms - m.born) / m.life;
    if (age <= 0 || age >= 1) continue;
    const glow = Math.sin(Math.PI * age);
    const x = m.x + m.dx * age;
    const y = m.y + m.dy * age;
    c.fillStyle = `rgba(167,139,250,${0.22 * glow})`;
    c.beginPath();
    c.arc(x, y, m.size * 3.4, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = `rgba(238,234,255,${0.95 * glow})`;
    c.beginPath();
    c.arc(x, y, m.size, 0, Math.PI * 2);
    c.fill();
  }
}

/** The small breath of light at the button while it settles. */
function drawPulse(c: CanvasRenderingContext2D, x: number, y: number, p: number, rgb: string) {
  const r = 18 + 22 * sine(p);
  const glow = c.createRadialGradient(x, y, 6, x, y, r);
  const a = 0.5 * Math.sin(Math.PI * p);
  glow.addColorStop(0, `rgba(${rgb},0)`);
  glow.addColorStop(0.6, `rgba(${rgb},${a})`);
  glow.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = glow;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** Calls `frame` with the elapsed time on every paint until stopped. */
function loop(frame: (ms: number) => void) {
  const t0 = performance.now();
  let raf = requestAnimationFrame(function tick(now) {
    frame(Math.max(0, now - t0));
    raf = requestAnimationFrame(tick);
  });
  return () => cancelAnimationFrame(raf);
}

/** Reduced motion: no delay, wave or particles. Only a 200ms crossfade. */
async function crossfade(apply: () => void) {
  const root = document.documentElement;
  if (typeof document.startViewTransition === "function") {
    root.dataset.themeWave = "fade";
    try {
      await document.startViewTransition(apply).finished;
    } finally {
      delete root.dataset.themeWave;
    }
    return;
  }
  root.classList.add("theme-fade");
  void root.offsetWidth; // the transition has to be in place before the colours change
  apply();
  await wait(220);
  root.classList.remove("theme-fade");
}

async function sweep(at: Point, to: Mode, apply: () => void) {
  const root = document.documentElement;
  const canvas = document.createElement("canvas");
  canvas.className = "theme-wave-canvas";
  canvas.setAttribute("aria-hidden", "true");
  document.body.appendChild(canvas);
  const stops: (() => void)[] = [];
  try {
    const c = canvas.getContext("2d");
    if (!c) return apply();
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    c.scale(dpr, dpr);
    c.lineJoin = "round";

    const ribbons = RIBBONS[to];
    const paper = rgbOf(THEME_BG[to]);
    const far = Math.hypot(Math.max(at.x, w - at.x), Math.max(at.y, h - at.y));
    const g: Geometry = { x: at.x, y: at.y, max: far + MAX_SWELL + 8 };
    const motes = to === "dark" ? makeMotes(g, w, h) : [];
    const view = typeof document.startViewTransition === "function";

    // 1. Anticipation: the button settles and glows. The page is still live.
    const stopPulse = loop((ms) => {
      c.clearRect(0, 0, w, h);
      drawPulse(c, at.x, at.y, clamp(ms / DELAY), ribbons[0].rgb);
    });
    stops.push(stopPulse);
    await wait(DELAY);
    stopPulse();
    c.clearRect(0, 0, w, h);

    const paint = (ms: number) => {
      c.clearRect(0, 0, w, h);
      // The ribbons ease in, linger at the far edges and dissolve over the tail.
      c.globalAlpha = clamp(ms / 180) * (1 - sine(clamp((ms - SWEEP) / TAIL)));
      const edge = outline(g, ms, ribbons[0].phase);
      trace(c, edge);
      if (view) {
        // A veil of the incoming paper colour softens the clipped edge.
        feather(c, paper, [[84, 0.14], [56, 0.18], [34, 0.24], [18, 0.32], [7, 0.5]]);
      } else {
        c.fillStyle = THEME_BG[to];
        c.fill();
        feather(c, paper, [[84, 0.22], [48, 0.34], [22, 0.5]]);
      }
      ribbons.forEach((r, i) => {
        trace(c, i ? outline(g, ms, r.phase, r.lag) : edge);
        const k = 1 - i * 0.2;
        feather(c, r.rgb, [[76, 0.05 * k], [46, 0.07 * k], [24, 0.11 * k], [9, 0.16 * k], [2, 0.22 * k]]);
      });
      drawMotes(c, motes, ms);
    };

    if (!view) {
      let swapped = false;
      stops.push(loop((ms) => {
        // Once the sweep has covered everything, change the theme under the wash.
        if (ms >= SWEEP && !swapped) {
          swapped = true;
          apply();
        }
        paint(ms);
        if (ms >= SWEEP) canvas.style.opacity = String(1 - sine(clamp((ms - SWEEP) / TAIL)));
      }));
      await wait(SWEEP + TAIL);
      apply(); // in case no frame ran, e.g. a hidden tab
      return;
    }

    // 2. Sweep: reveal the new theme from the button outwards.
    root.style.setProperty("--wave-x", `${at.x}px`);
    root.style.setProperty("--wave-y", `${at.y}px`);
    root.dataset.themeWave = "wave";
    const transition = document.startViewTransition(apply);
    try {
      await transition.ready;
    } catch {
      return; // skipped (hidden tab, resize): the theme has still changed
    }
    // Phones with a collapsing address bar offset the snapshot from the viewport.
    let dx = 0;
    let dy = 0;
    try {
      const m = new DOMMatrixReadOnly(getComputedStyle(root, "::view-transition-group(theme-wave)").transform);
      dx = m.m41;
      dy = m.m42;
    } catch {
      // No offset to correct.
    }
    const frames = Array.from({ length: KEYFRAMES + 1 }, (_, i) => ({
      clipPath: `polygon(${outline(g, (i / KEYFRAMES) * SWEEP)
        .map((p) => `${(p.x + dx).toFixed(1)}px ${(p.y + dy).toFixed(1)}px`)
        .join(",")})`,
    }));
    const reveal = root.animate(frames, { duration: SWEEP, easing: "linear", fill: "both", pseudoElement: "::view-transition-new(root)" });
    let started = 0;
    stops.push(loop((ms) => {
      // Follow the reveal's own clock while it runs, so edge and ribbons stay together.
      if (reveal.playState === "running") {
        const t = Number(reveal.currentTime ?? ms);
        started = ms - t;
        paint(t);
      } else paint(Math.max(SWEEP, ms - started));
    }));
    await transition.finished;
    // 3. Tail: the glow and last motes dissolve over the finished page.
    await wait(TAIL);
  } finally {
    stops.forEach((stop) => stop());
    canvas.remove();
    delete root.dataset.themeWave;
    root.style.removeProperty("--wave-x");
    root.style.removeProperty("--wave-y");
  }
}

let busy = false;
export const waveBusy = () => busy;

/** Runs one theme change at a time. `apply` repaints the page and is safe to call twice. */
export async function runThemeWave({ at, to, calm, apply }: { at: Point; to: Mode; calm: boolean; apply: () => void }) {
  if (busy) return;
  busy = true;
  try {
    await (calm ? crossfade(apply) : sweep(at, to, apply));
  } catch {
    apply(); // the theme matters more than the flourish
  } finally {
    busy = false;
  }
}
