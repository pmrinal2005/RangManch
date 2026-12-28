/**
 * Stage lighting for a mood: a light grade, an edge vignette and a little
 * moving weather. Always faint, drawn under the captions, and still when motion
 * is reduced.
 */
import type { Frame } from "../format";
import type { Mood } from "../story/mood";

type Ctx = CanvasRenderingContext2D;

interface Look {
  /** Colour wash over the whole frame. */
  wash: [number, number, number, number];
  /** Edge darkening or tint. */
  edge: [number, number, number, number];
  glow?: [number, number, number, number];
}

const LOOKS: Record<Mood, Look> = {
  warm: { wash: [255, 186, 110, 0.05], edge: [80, 35, 10, 0.18], glow: [255, 214, 150, 0.22] },
  curious: { wash: [140, 120, 255, 0.07], edge: [35, 20, 80, 0.26], glow: [190, 170, 255, 0.14] },
  tense: { wash: [40, 55, 100, 0.14], edge: [8, 6, 20, 0.46] },
  rainy: { wash: [80, 120, 170, 0.14], edge: [15, 30, 55, 0.32] },
  market: { wash: [255, 160, 80, 0.06], edge: [70, 30, 20, 0.2], glow: [255, 200, 120, 0.14] },
  calm: { wash: [150, 210, 200, 0.06], edge: [20, 50, 60, 0.18], glow: [220, 245, 230, 0.18] },
  alert: { wash: [200, 50, 30, 0.07], edge: [150, 20, 10, 0.4] },
};

const rgba = (c: [number, number, number, number], k: number) => `rgba(${c[0]},${c[1]},${c[2]},${(c[3] * k).toFixed(3)})`;

function paint(ctx: Ctx, mood: Mood, frame: Frame, tMs: number, strength: number, still: boolean) {
  if (strength <= 0) return;
  const { w, h } = frame;
  const look = LOOKS[mood];
  ctx.fillStyle = rgba(look.wash, strength);
  ctx.fillRect(0, 0, w, h);
  if (look.glow) {
    const g = ctx.createRadialGradient(w * 0.78, h * 0.08, 8, w * 0.78, h * 0.08, Math.max(w, h) * 0.6);
    g.addColorStop(0, rgba(look.glow, strength));
    g.addColorStop(1, rgba(look.glow, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  // An urgent beat breathes slowly; it never flashes.
  const pulse = mood === "alert" && !still ? 0.8 + 0.2 * Math.sin(tMs / 420) : 1;
  const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.hypot(w, h) * 0.56);
  v.addColorStop(0, rgba(look.edge, 0));
  v.addColorStop(1, rgba(look.edge, strength * pulse));
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);

  const t = still ? 0 : tMs;
  if (mood === "rainy") {
    ctx.strokeStyle = `rgba(210,230,255,${0.3 * strength})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let i = 0; i < 46; i++) {
      const x = (i * 97.3) % (w + 40);
      const y = ((i * 61.7 + t * (0.42 + (i % 5) * 0.03)) % (h + 30)) - 20;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 4, y + 13);
    }
    ctx.stroke();
  } else if (mood === "warm" || mood === "market" || mood === "curious" || mood === "calm") {
    const count = mood === "market" ? 16 : 9;
    ctx.fillStyle = mood === "curious" ? `rgba(225,215,255,${0.5 * strength})` : `rgba(255,232,180,${0.42 * strength})`;
    for (let i = 0; i < count; i++) {
      const x = ((i * 131.7 + (mood === "market" ? t * 0.018 : Math.sin(t / 2100 + i) * 14)) % w + w) % w;
      const y = (((i * 83.9 - t * 0.008) % (h * 0.7)) + h * 0.7) % (h * 0.7);
      ctx.beginPath();
      ctx.arc(x, y, 1.2 + (i % 3) * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Cross-fades from the last mood to this one. */
export function drawAtmosphere(ctx: Ctx, mood: Mood, from: Mood | undefined, frame: Frame, tMs: number, still: boolean) {
  const k = still ? 1 : Math.min(1, Math.max(0, tMs / 1200));
  ctx.save();
  if (from && from !== mood && k < 1) paint(ctx, from, frame, tMs, 1 - k, still);
  paint(ctx, mood, frame, tMs, from === mood ? 1 : k, still);
  ctx.restore();
}
