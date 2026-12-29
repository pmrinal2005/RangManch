import type { Palette, Story } from "../contracts";
import type { Timeline } from "../state/timeline";
import { backdropLayer, drawRain, H, paintingLayer, W } from "./backdrops";
import { drawFigure, drawPlaces } from "./draw";
import type { AssetMap, PreparedAsset } from "./sketch";

type Ctx = CanvasRenderingContext2D;

/** A window onto the scene, in stage units: centre x, top y and height. */
export interface WideView {
  x: number;
  y: number;
  h: number;
}

/**
 * A scene in landscape, for posters and the hero. Same drawings and same
 * backdrops as the stage. The scenery is mirrored past its edges, so the
 * street, the hills and the sky simply carry on.
 */
export function drawWide(ctx: Ctx, story: Story, assets: AssetMap, timeline: Timeline, tMs: number, view: WideView) {
  const k = ctx.canvas.height / view.h;
  const w = ctx.canvas.width / k;
  const left = view.x - w / 2;
  ctx.setTransform(k, 0, 0, k, -left * k, -view.y * k);
  ctx.globalAlpha = 1;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const { painting } = timeline.scene;
  if (painting) {
    const layer = paintingLayer(painting, story.palette, left, w, Math.min(3, k));
    const below = view.y + view.h - H;
    if (below > 0) ctx.drawImage(layer, 0, layer.height - 3, layer.width, 2, left, H - 2, w, below + 4);
    ctx.drawImage(layer, left, 0, w, H);
  }
  const layer = painting ? null : backdropLayer(timeline.scene.backdrop, story.palette, Math.min(1080, W * k));
  for (let i = Math.floor(left / W); i <= Math.floor((left + w) / W); i++) {
    ctx.save();
    ctx.translate(i * W, 0);
    if (i % 2) {
      ctx.translate(W, 0);
      ctx.scale(-1, 1);
    }
    if (layer) {
      ctx.drawImage(layer, 0, 0, W + 0.6, H);
      const below = view.y + view.h - H;
      if (below > 0) ctx.drawImage(layer, 0, layer.height - 3, layer.width, 2, 0, H - 2, W + 0.6, below + 4);
    }
    if (timeline.scene.backdrop === "rain") drawRain(ctx, timeline.reduced ? 0 : tMs, story.palette);
    ctx.restore();
  }
  drawPlaces(ctx, story, assets, timeline, tMs);
}

export interface TroupeMember {
  asset: PreparedAsset;
  palette: Palette;
  /** Fractions of the picture width and height; the figure stands on y. */
  x: number;
  y: number;
  scale: number;
  flip?: boolean;
  /** Milliseconds until this one starts drawing itself. Leave out for a finished drawing. */
  from?: number;
}

/** The empty theatre with the whole company on it. Used by the hero's first slide. */
export function drawTheatre(ctx: Ctx, troupe: TroupeMember[], tMs: number, still: boolean, light = 0.68) {
  const h = 360;
  const k = ctx.canvas.height / h;
  const w = ctx.canvas.width / k;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.globalAlpha = 1;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const floor = 268;

  ctx.fillStyle = "#17111c";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#231929";
  ctx.fillRect(w * 0.06, 0, w * 0.88, floor);
  ctx.fillStyle = "#4a3040";
  ctx.fillRect(0, floor, w, h - floor);
  ctx.strokeStyle = "#392432";
  ctx.lineWidth = 2;
  const mid = w * light;
  for (let i = -9; i <= 9; i++) {
    ctx.beginPath();
    ctx.moveTo(mid + i * 60, floor);
    ctx.lineTo(mid + i * 104, h);
    ctx.stroke();
  }

  // Two lamps, crossing over the company.
  for (const from of [mid - 150, mid + 150]) {
    const cone = ctx.createLinearGradient(0, 0, 0, h);
    cone.addColorStop(0, "rgba(255,214,150,0.30)");
    cone.addColorStop(1, "rgba(255,214,150,0.03)");
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(from - 16, -10);
    ctx.lineTo(from + 16, -10);
    ctx.lineTo(mid + 236, h - 34);
    ctx.lineTo(mid - 236, h - 34);
    ctx.closePath();
    ctx.fill();
  }
  ctx.save();
  ctx.translate(mid, h - 46);
  ctx.scale(1, 0.18);
  const pool = ctx.createRadialGradient(0, 0, 20, 0, 0, 270);
  pool.addColorStop(0, "rgba(255,222,170,0.6)");
  pool.addColorStop(1, "rgba(255,190,110,0)");
  ctx.fillStyle = pool;
  ctx.beginPath();
  ctx.arc(0, 0, 270, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  for (const m of troupe) {
    const since = m.from === undefined || still ? 1e6 : tMs - m.from;
    if (since < 0) continue;
    const { asset } = m.asset;
    const x = w * m.x;
    const y = h * m.y;
    ctx.save();
    ctx.globalAlpha = 0.28 * Math.min(1, since / 900);
    ctx.fillStyle = "#120c16";
    ctx.beginPath();
    ctx.ellipse(x, y + 2, asset.w * m.scale * 0.36, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.translate(x, y);
    const breath = still ? 0 : Math.sin(tMs / 780 + m.x * 9) * 0.009;
    ctx.scale(m.scale * (m.flip ? -1 : 1) * (1 - breath * 0.5), m.scale * (1 + breath));
    ctx.translate(-asset.w / 2, -asset.h);
    drawFigure(ctx, m.asset, m.palette, { tMs, since, emotion: "happy", open: 0, still });
    ctx.restore();
  }

  // Curtains, drawn last so they frame everything.
  const drape = (dir: 1 | -1) => {
    const c = (n: number) => (dir === 1 ? n : w - n);
    const wide = Math.max(34, w * 0.07);
    ctx.fillStyle = "#8f2f3f";
    ctx.beginPath();
    ctx.moveTo(c(-4), -4);
    ctx.lineTo(c(wide * 1.5), -4);
    ctx.bezierCurveTo(c(wide * 1.2), 120, c(wide * 1.3), 220, c(wide * 0.8), h + 4);
    ctx.lineTo(c(-4), h + 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#6d2130";
    ctx.lineWidth = 4;
    for (const n of [0.3, 0.66, 1.02]) {
      ctx.beginPath();
      ctx.moveTo(c(wide * n * 1.35), -4);
      ctx.bezierCurveTo(c(wide * n * 1.15), 120, c(wide * n * 1.2), 230, c(wide * n * 0.7), h + 4);
      ctx.stroke();
    }
  };
  drape(1);
  drape(-1);
  const scallops = Math.max(4, Math.round(w / 74));
  const each = w / scallops;
  ctx.fillStyle = "#a33a4b";
  ctx.strokeStyle = "#6d2130";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-6, -6);
  ctx.lineTo(-6, 22);
  for (let i = 0; i < scallops; i++) ctx.quadraticCurveTo(each * (i + 0.5), 50, each * (i + 1), 22);
  ctx.lineTo(w + 6, -6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}
