import { speakerOf } from "../story/cast";
import { drawAtmosphere } from "./atmosphere";
import type { Entity, Emotion, Palette, Placement, Story } from "../contracts";
import { FRAMES, type Frame } from "../format";
import { composePlaces } from "./compose";
import { assetBox, envelopeAt, lineAt, PRESENT, type TimedLine, type Timeline } from "../state/timeline";
import { backdropLayer, drawRain, H, paintingLayer, paintScenery, W } from "./backdrops";
import { layoutText, roundRect } from "./layout";
import {
  applyMotion,
  clamp01,
  drawPart,
  easeInOut,
  easeOut,
  SKETCH_MS,
  type AssetMap,
  type PreparedAsset,
} from "./sketch";

/**
 * The one renderer. Pure: the same (story, assets, timeline, tMs) always gives
 * the same picture. No clocks, no loading and no randomness in here.
 */
export const CAPTION_SIZE = 25; // stage units; 22px or more on a 360px phone
const SAFE_X = W * 0.08;
const SAFE_BOTTOM = H * 0.88;
const SAFE_TOP = 52;
/** Scenes sit a little high, so captions cover floor and not feet. */
const LIFT = 46;

type Ctx = CanvasRenderingContext2D;

function seedOf(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 997;
  return h / 100;
}

interface FaceState {
  emotion: Emotion;
  open: number;
  tMs: number;
  seed: number;
  still: boolean;
}

function drawFace(ctx: Ctx, p: PreparedAsset, palette: Palette, s: FaceState) {
  const face = p.asset.face;
  if (!face) return;
  const ink = palette.ink;
  ctx.lineCap = "round";
  const period = 3300 + s.seed * 160;
  const phase = (s.tMs + s.seed * 900) % period;
  const shut = !s.still && phase < 140 ? Math.sin((phase / 140) * Math.PI) : 0;
  const wide = s.emotion === "surprised" ? 1.28 : s.emotion === "worried" ? 1.06 : 1;
  for (const [i, e] of face.eyes.entries()) {
    const r = e.r * wide;
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(1.4, r * 0.3);
    ctx.beginPath();
    ctx.ellipse(e.x, e.y, r * 1.15, Math.max(0.6, r * 1.3 * (1 - shut)), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (shut < 0.7) {
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(e.x + r * 0.22, e.y + r * 0.1, r * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(e.x + r * 0.42, e.y - r * 0.2, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
    if (face.brows) {
      const side = face.eyes.length > 1 && i === 0 ? -1 : 1;
      const lift = s.emotion === "surprised" ? 5 : s.emotion === "worried" ? 2 : 0;
      const slant = s.emotion === "worried" ? 3.2 * side : s.emotion === "happy" ? -0.8 * side : 0;
      ctx.lineWidth = Math.max(1.8, r * 0.46);
      ctx.beginPath();
      ctx.moveTo(e.x - r * 1.2, e.y - r * 2.05 - lift - slant * -0.5);
      ctx.lineTo(e.x + r * 1.2, e.y - r * 2.05 - lift - slant * 0.5 + slant);
      ctx.stroke();
    }
  }
  const { x, y, w, kind } = face.mouth;
  const open = clamp01(s.open);
  if (kind === "beak") {
    const jaw = open * 0.5;
    ctx.lineWidth = 3;
    ctx.strokeStyle = ink;
    ctx.fillStyle = palette.secondary;
    ctx.save();
    ctx.translate(x, y);
    ctx.save();
    ctx.rotate(jaw);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w * 0.82, 2);
    ctx.lineTo(0, w * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.rotate(-jaw * 0.35);
    ctx.beginPath();
    ctx.moveTo(-1, -w * 0.4);
    ctx.quadraticCurveTo(w * 0.7, -w * 0.32, w, 3);
    ctx.lineTo(-1, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.6;
  if (open < 0.08) {
    const curve = s.emotion === "happy" ? w * 0.42 : s.emotion === "worried" ? -w * 0.26 : s.emotion === "surprised" ? 0 : w * 0.2;
    if (s.emotion === "surprised") {
      ctx.fillStyle = "#6b2436";
      ctx.beginPath();
      ctx.ellipse(x, y, w * 0.2, w * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      return;
    }
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y - curve * 0.3);
    ctx.quadraticCurveTo(x, y + curve, x + w / 2, y - curve * 0.3);
    ctx.stroke();
    return;
  }
  const mh = w * (0.12 + open * 0.42);
  const mw = w * (0.46 - open * 0.08);
  ctx.beginPath();
  ctx.ellipse(x, y + mh * 0.15, mw, mh, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#6b2436";
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = "#e8788a";
  ctx.beginPath();
  ctx.ellipse(x, y + mh * 0.95, mw * 0.8, mh * 0.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.stroke();
}

interface FigureState {
  tMs: number;
  since: number;
  emotion: Emotion;
  open: number;
  still: boolean;
}

/** Draws a prepared asset in its own coordinate space. */
export function drawFigure(ctx: Ctx, p: PreparedAsset, palette: Palette, s: FigureState) {
  const seed = seedOf(p.asset.id);
  const own = p.asset.colors ? { ...palette, ...p.asset.colors } : palette;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  p.parts.forEach((part, i) => {
    ctx.save();
    applyMotion(ctx, part, s.tMs, seed, s.still);
    drawPart(ctx, part, i, p.parts.length, s.since, own, s.still);
    if (p.asset.face?.part === part.id) {
      const a = clamp01((s.since - SKETCH_MS * 0.72) / 240);
      if (a > 0) {
        ctx.globalAlpha *= a;
        drawFace(ctx, p, own, { emotion: s.emotion, open: s.open, tMs: s.tMs, seed, still: s.still });
      }
    }
    ctx.restore();
  });
}

/** A labelled stand-in for a drawing that is late or could not be drawn. */
function drawSimpleShape(ctx: Ctx, member: Entity, tl: Timeline, palette: Palette, place: Placement, open: number) {
  const w = member.hero ? 96 : 74;
  const h = member.hero ? 122 : 66;
  const lift = open * 5;
  ctx.save();
  ctx.translate(place.x, place.y);
  roundRect(ctx, -w / 2, -h - lift, w, h + lift, 30);
  ctx.fillStyle = palette.light;
  ctx.fill();
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 3.5;
  ctx.setLineDash([9, 8]);
  ctx.stroke();
  ctx.setLineDash([]);
  if (member.hero) {
    ctx.fillStyle = palette.ink;
    for (const dx of [-15, 15]) {
      ctx.beginPath();
      ctx.arc(dx, -h * 0.72 - lift, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.52 - lift, 10, 2.5 + open * 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const font = `600 17px ${tl.font}`;
  const block = layoutText(ctx, member.nameLocal, font, 17, w - 10, 1.4);
  ctx.font = font;
  ctx.fillStyle = palette.ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  block.lines.slice(0, 2).forEach((l, i) => ctx.fillText(l, 0, (member.hero ? -h * 0.24 : -h * 0.5) + i * block.lineHeight));
  ctx.restore();
}

/** A dashed figure that keeps the place of whoever is still being drawn. */
function drawOutline(ctx: Ctx, member: Entity, tl: Timeline, x: number, y: number, tMs: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = "rgba(255,240,215,0.62)";
  ctx.lineWidth = 2.5;
  ctx.setLineDash([7, 7]);
  ctx.lineDashOffset = -tMs / 60;
  ctx.beginPath();
  ctx.arc(0, -104, 25, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-36, 0);
  ctx.quadraticCurveTo(-42, -74, 0, -74);
  ctx.quadraticCurveTo(42, -74, 36, 0);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.ellipse(0, 2, 46, 8, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = `600 17px ${tl.font}`;
  ctx.fillStyle = "rgba(255,243,223,0.9)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(member.nameLocal, 0, -30);
  ctx.restore();
}

function drawPlacement(ctx: Ctx, story: Story, assets: AssetMap, tl: Timeline, tMs: number, place: Placement, line?: TimedLine) {
  const member = story.entities.find((c) => c.id === place.ref);
  if (!member) return;
  const still = tl.reduced;
  const speaking = line?.who === place.ref;
  const open = speaking ? envelopeAt(line, tMs) : 0;
  const prepared = assets[member.assetId];
  const arrival = tl.arrivals[member.assetId];
  const progress = clamp01(tMs / Math.max(1, tl.durationMs));
  const seed = seedOf(place.ref);

  let x = place.x + (still ? place.travel * 0.5 : place.travel * easeInOut(progress));
  let y = place.y;
  if (place.enter !== "none" && !still) {
    const k = easeOut(tMs / 1000);
    x += (place.enter === "left" ? -1 : 1) * (240 + Math.max(0, (tl.frame?.w ?? W) - W) / 2) * (1 - k);
    y -= Math.abs(Math.sin(k * Math.PI * 3)) * 9 * (1 - k);
  }
  const since = arrival === undefined ? -1 : tMs - arrival;
  if (tl.prelude && (!prepared || since < 0)) {
    drawOutline(ctx, member, tl, x, y, still ? 0 : tMs);
    return;
  }
  if (prepared && since < 0 && !tl.standIns?.[member.assetId]) return; // about to sketch itself in
  if (!prepared || since < 0) {
    drawSimpleShape(ctx, member, tl, story.palette, { ...place, x, y }, open);
    return;
  }
  const { asset } = prepared;
  const breath = still ? 0 : Math.sin(tMs / 780 + seed) * 0.009;
  const tilt = tl.question?.asker === place.ref && tl.question.tiltFrom !== undefined ? easeOut((tMs - tl.question.tiltFrom) / 400) * 0.09 : 0;

  // contact shadow
  if (asset.face || member.hero) {
    ctx.save();
    ctx.globalAlpha *= 0.2 * clamp01(since / 600);
    ctx.fillStyle = story.palette.ink;
    ctx.beginPath();
    ctx.ellipse(x, y + 2, asset.w * place.scale * 0.38, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(x, y - open * 2.5);
  ctx.rotate((place.rot * Math.PI) / 180 + tilt);
  ctx.scale(place.scale * (place.flip ? -1 : 1) * (1 - breath * 0.5), place.scale * (1 + breath));
  ctx.translate(-asset.w / 2, -asset.h);
  drawFigure(ctx, prepared, story.palette, {
    tMs,
    since,
    emotion: speaking && line ? line.emotion : place.emotion,
    open,
    still,
  });
  ctx.restore();
}

/** Everyone in a scene, back to front. Used by posters, which bring their own camera. */
export function drawPlaces(ctx: Ctx, story: Story, assets: AssetMap, tl: Timeline, tMs: number) {
  for (const place of [...tl.scene.place].sort((a, b) => a.z - b.z)) drawPlacement(ctx, story, assets, tl, tMs, place);
}

interface Camera {
  cx: number;
  cy: number;
  zoom: number;
}
function headOf(story: Story, assets: AssetMap, place: Placement): { x: number; y: number } {
  const id = story.entities.find((c) => c.id === place.ref)?.assetId;
  const a = id ? assets[id]?.asset : undefined;
  return { x: place.x + place.travel * 0.5, y: place.y - (a ? a.h * place.scale : 120) };
}
const frameOf = (tl: Timeline): Frame => tl.frame ?? FRAMES["9:16"];

/** A reel keeps the camera's feel at a fraction of the push, so nobody at the edge is cut off. */
function cameraAt(story: Story, assets: AssetMap, tl: Timeline, tMs: number): Camera {
  const cam = liveCamera(story, assets, tl, tMs);
  if (!tl.gentle) return cam;
  const frame = frameOf(tl);
  const zoom = 1 + (cam.zoom - 1) * 0.2;
  // Pans shrink with the zoom, and never past the painted picture.
  const slack = (frame.w / 2) * (1 - 1 / zoom);
  const halfH = frame.h / 2 / zoom;
  const [top, bottom] = frame.id === "9:16" ? [halfH, H - halfH + LIFT] : [frame.top + halfH, frame.top + frame.h - halfH];
  return { zoom, cx: Math.min(W / 2 + slack, Math.max(W / 2 - slack, cam.cx)), cy: Math.min(bottom, Math.max(top, cam.cy)) };
}

function liveCamera(story: Story, assets: AssetMap, tl: Timeline, tMs: number): Camera {
  const frame = frameOf(tl);
  const tall = frame.id === "9:16";
  const lift = tall ? LIFT : 0;
  const middle = frame.top + frame.h / 2;
  const target = tl.question?.asker ?? tl.scene.focus;
  const place = tl.scene.place.find((p) => p.ref === target);
  if (tl.prelude) return { cx: W / 2, cy: middle - lift, zoom: 1 };
  // Reduced motion: no travelling, zooming or shaking.
  const move = tl.reduced ? undefined : tl.camera;
  const whole = Number.isFinite(tl.durationMs) ? easeInOut(clamp01(tMs / Math.max(1, tl.durationMs))) : 0;
  const clampTo = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
  const baseY = tall ? H / 2 + LIFT : middle;
  // Keeps a zoomed view inside the painted picture, so no empty edge can show.
  const framed = (cam: Camera): Camera => {
    const halfW = frame.w / 2 / cam.zoom;
    const halfH = frame.h / 2 / cam.zoom;
    return {
      zoom: cam.zoom,
      cx: clampTo(cam.cx, W / 2 - frame.w / 2 + halfW, W / 2 + frame.w / 2 - halfW),
      cy: tall ? clampTo(cam.cy, halfH, H - halfH + LIFT) : clampTo(cam.cy, frame.top + halfH, frame.top + frame.h - halfH),
    };
  };

  let cam: Camera;
  if (!tl.question && move === "drift") {
    const zoom = tall ? 1.09 : 1.05;
    const slack = frame.w / 2 - frame.w / 2 / zoom;
    const way = tl.scene.id.charCodeAt(tl.scene.id.length - 1) % 2 ? 1 : -1;
    cam = { zoom, cx: W / 2 + way * slack * (whole * 2 - 1), cy: baseY };
  } else if (!tl.question && move === "pull") {
    const zoom = 1 + (tall ? 0.13 : 0.07) * (1 - whole);
    const head = place ? headOf(story, assets, place) : { x: W / 2, y: baseY };
    cam = { zoom, cx: W / 2 + (head.x - W / 2) * (1 - whole) * 0.5, cy: baseY };
  } else if (!place) {
    cam = { cx: W / 2, cy: middle, zoom: 1 };
  } else {
    const k = tl.reduced ? 1 : easeInOut(tMs / (move === "push" ? 2600 : 1700));
    // Other frames are already filled, so the camera barely pushes in and nobody is trimmed.
    let zoom = 1 + (tl.question ? (tall ? 0.2 : 0.05) : tall ? 0.09 : 0.03) * k;
    if (move === "push" && !tl.question) zoom = 1 + (tall ? 0.15 : 0.07) * (k * 0.65 + whole * 0.35);
    if (move === "hold") zoom = 1;
    if (tl.reduced && !tl.question) zoom = 1;
    const head = headOf(story, assets, place);
    const halfW = frame.w / 2 / zoom;
    const halfH = frame.h / 2 / zoom;
    const acrossX = clampTo(W / 2 + (head.x - W / 2) * k, W / 2 - frame.w / 2 + halfW, W / 2 + frame.w / 2 - halfW);
    if (tl.question) {
      // Keep the asker's face between the bubble above and the answer dock below.
      const to = tall ? Math.min(H + LIFT - halfH, Math.max(halfH, head.y + 90)) : clampTo(head.y + frame.h * 0.1, frame.top + halfH, frame.top + frame.h - halfH);
      return { zoom, cx: acrossX, cy: middle + (to - middle) * k };
    }
    const cy = tall
      ? clampTo(H / 2 + (head.y + 70 - H / 2) * k * 0.7, halfH, H - halfH) + LIFT
      : clampTo(middle + (head.y + 70 - middle) * k * 0.5, frame.top + halfH, frame.top + frame.h - halfH);
    cam = { zoom, cx: acrossX, cy };
  }
  // A short, decaying jolt for a surprise or an emergency.
  if (move === "shake" && tMs < 750) {
    const fade = 1 - tMs / 750;
    const zoom = Math.max(cam.zoom, 1.06);
    const at = framed({ zoom, cx: cam.cx, cy: cam.cy });
    const amp = 6 * fade;
    return framed({ zoom, cx: at.cx + Math.sin(tMs / 23) * amp, cy: at.cy + Math.cos(tMs / 31) * amp * 0.7 });
  }
  return move ? framed(cam) : cam;
}

/**
 * Long Tamil or Malayalam lines can run to six rows and cover the speaker.
 * Past four rows the type steps down, never below three quarters of the chosen size.
 */
export function fitCaption(ctx: Ctx, text: string, family: string, wanted: number, maxWidth: number) {
  const floor = Math.round(wanted * 0.75);
  let size = wanted;
  for (;;) {
    const font = `600 ${size}px ${family}`;
    const block = layoutText(ctx, text, font, size, maxWidth);
    if (block.lines.length <= 4 || size <= floor) return { size, font, block };
    size = Math.max(floor, size - 2);
  }
}

function drawCaption(ctx: Ctx, story: Story, assets: AssetMap, tl: Timeline, tMs: number, cam: Camera, line: TimedLine) {
  const p = story.palette;
  const padX = 14;
  const frame = frameOf(tl);
  const tall = frame.id === "9:16";
  const safeX = tall ? SAFE_X : Math.min(32, frame.w * 0.08);
  const safeBottom = tall ? SAFE_BOTTOM : frame.h * 0.93;
  const safeTop = tall ? SAFE_TOP : Math.min(SAFE_TOP, frame.h * 0.06);
  const maxText = (tall ? W - SAFE_X * 2 : Math.min(560, frame.w * 0.84)) - padX * 2;
  const { size, font, block } = fitCaption(ctx, line.text, tl.font, tl.captionSize ?? CAPTION_SIZE, maxText);
  const speaker = story.entities.find((c) => c.id === line.who);
  const place = tl.scene.place.find((q) => q.ref === line.who);
  const w = Math.max(block.width + padX * 2, 120);
  const h = block.height + 18;
  const alpha = clamp01((tMs - line.startMs) / 160);
  ctx.save();
  ctx.globalAlpha = alpha;
  let x = (frame.w - w) / 2;
  let y = safeBottom - h;
  // In a short picture a long line may not fit above the head. It then sits at the foot, without a tail.
  let bubble = Boolean(speaker && place);
  if (bubble && !tall && place) {
    const hy = (headOf(story, assets, place).y - cam.cy) * cam.zoom + frame.h / 2;
    if (safeTop + 14 + h > hy + 24) bubble = false;
  }
  if (bubble && place) {
    const head = headOf(story, assets, place);
    const hx = (head.x - cam.cx) * cam.zoom + frame.w / 2;
    const hy = (head.y - cam.cy) * cam.zoom + frame.h / 2;
    x = Math.min(frame.w - safeX - w, Math.max(safeX, hx - w / 2));
    y = Math.max(safeTop + 14, Math.min(hy - h - 26, frame.h * 0.34 - h * 0.5));
    // tail
    const tx = Math.min(x + w - 26, Math.max(x + 26, hx));
    const tipY = Math.min(y + h + 20, Math.max(y + h + 10, hy - 4));
    ctx.beginPath();
    ctx.moveTo(tx - 11, y + h - 5);
    ctx.lineTo(tx + Math.max(-14, Math.min(14, (hx - tx) * 0.5)), tipY);
    ctx.lineTo(tx + 11, y + h - 5);
    ctx.closePath();
    ctx.fillStyle = p.light;
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = 3;
    ctx.fill();
    ctx.stroke();
    ctx.lineJoin = "round";
  }
  roundRect(ctx, x, y, w, h, 18);
  ctx.fillStyle = p.light;
  ctx.fill();
  ctx.strokeStyle = p.ink;
  ctx.lineWidth = 3;
  ctx.stroke();
  if (bubble && place) {
    // hide the seam between bubble and tail
    const head = headOf(story, assets, place);
    const hx = (head.x - cam.cx) * cam.zoom + frame.w / 2;
    const tx = Math.min(x + w - 26, Math.max(x + 26, hx));
    ctx.fillStyle = p.light;
    ctx.fillRect(tx - 9, y + h - 6, 18, 6.5);
  }
  if (line.kind === "rule") {
    // Under the name tag, so the tag stays readable.
    roundRect(ctx, x - 4, y - 4, w + 8, h + 8, 21);
    ctx.strokeStyle = "#ddf34a";
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  // Who is speaking: name and colour. The narrator has a tag and border of their own.
  const voice = speakerOf(story, line.who);
  if (voice.narrator) {
    ctx.setLineDash([2, 7]);
    ctx.strokeStyle = voice.color;
    roundRect(ctx, x + 4, y + 4, w - 8, h - 8, 14);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const tag = Math.max(15, size * 0.6);
  const th = tag * 1.7;
  ctx.font = `700 ${tag}px ${tl.font}`;
  const tw = ctx.measureText(voice.name).width + 20;
  roundRect(ctx, x + 12, y - th * 0.58, tw, th, th / 2);
  ctx.fillStyle = voice.color;
  ctx.fill();
  ctx.fillStyle = "#fff8ea";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(voice.name, x + 22, y - th * 0.06);
  ctx.font = line.kind === "lead" ? `italic ${font}` : font;
  ctx.fillStyle = p.ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  block.lines.forEach((l, i) => ctx.fillText(l, x + w / 2, y + 10 + block.lineHeight * (i + 0.5)));
  if (line.kind === "rule") drawRuleMarks(ctx, tl.font, line.tag ?? "", x, y, w, h, tag);
  ctx.restore();
}

/** Frames the page's own words as a quotation, with its rule number. The words themselves are unchanged. */
function drawRuleMarks(ctx: Ctx, family: string, label: string, x: number, y: number, w: number, h: number, size: number) {
  ctx.fillStyle = "#c2410c";
  ctx.font = `800 ${size * 2}px Georgia, serif`;
  ctx.textAlign = "center";
  ctx.fillText("“", x - 2, y + h * 0.6);
  ctx.fillText("”", x + w + 2, y + h * 0.75);
  ctx.font = `800 ${size * 0.85}px ${family}`;
  const tw = ctx.measureText(label).width + 18;
  const th = size * 1.5;
  roundRect(ctx, x + w / 2 - tw / 2, y + h - th * 0.3, tw, th, th / 2);
  ctx.fillStyle = "#ddf34a";
  ctx.fill();
  ctx.fillStyle = "#14160a";
  ctx.fillText(label, x + w / 2, y + h + th * 0.22);
}

function drawPrelude(ctx: Ctx, tl: Timeline, tMs: number) {
  const pre = tl.prelude;
  if (!pre?.title) return;
  const size = 32;
  const font = `700 ${size}px ${tl.font}`;
  const frame = frameOf(tl);
  const mid = frame.w / 2;
  const titleTop = Math.round(frame.h * 0.1625);
  const block = layoutText(ctx, pre.title, font, size, Math.min(560, frame.w - 120), 1.4);
  const k = tl.reduced ? 1 : clamp01((tMs - pre.titleAt) / 1100);
  const fade = clamp01((tMs - pre.titleAt - (tl.reduced ? 0 : 700)) / 450);
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = font;
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = "#ffd9a8";
  ctx.fillStyle = "#fff3df";
  block.lines.forEach((l, i) => {
    const y = titleTop + block.lineHeight * (i + 0.5);
    if (fade < 1 && !tl.reduced) {
      ctx.setLineDash([k * 130, 130]);
      ctx.strokeText(l, mid, y);
      ctx.setLineDash([]);
    }
    ctx.globalAlpha = fade;
    ctx.fillText(l, mid, y);
    ctx.globalAlpha = 1;
  });
  if (pre.brief) {
    const b = easeOut((tMs - pre.briefAt) / 600);
    const bf = `500 17px ${tl.font}`;
    const text = layoutText(ctx, pre.brief, bf, 17, Math.min(520, frame.w - 124));
    ctx.font = bf;
    ctx.globalAlpha = b;
    ctx.fillStyle = "#e6d6cf";
    text.lines.slice(0, 6).forEach((l, i) => ctx.fillText(l, mid, titleTop + 20 + block.height + text.lineHeight * i + (tl.reduced ? 0 : (1 - b) * 10)));
  }
  ctx.restore();
}

function drawConfetti(ctx: Ctx, sinceMs: number, frame: Frame) {
  const k = sinceMs / 1150;
  if (k <= 0 || k >= 1) return;
  const colours = ["#ff8a3d", "#ffc27d", "#ffe3bd", "#f5b942"];
  ctx.save();
  for (let i = 0; i < 34; i++) {
    const a = ((i * 137.5) % 360) * (Math.PI / 180);
    const v = 90 + ((i * 53) % 120);
    const x = frame.w / 2 + Math.cos(a) * v * easeOut(k) * 1.25;
    const y = (frame.h * 270) / H + Math.sin(a) * v * easeOut(k) + 210 * k * k;
    ctx.globalAlpha = 0.85 * (1 - k);
    ctx.fillStyle = colours[i % 4];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a + k * 6);
    ctx.fillRect(-4, -2.5, 8, 5);
    ctx.restore();
  }
  ctx.restore();
}

export function draw(ctx: Ctx, story: Story, assets: AssetMap, source: Timeline, tMs: number) {
  const frame = frameOf(source);
  const tall = frame.id === "9:16";
  // Everything below reads the scene as staged for this frame.
  const timeline = tall ? source : { ...source, scene: { ...source.scene, place: composePlaces(source.scene.place, story, assets, frame) } };
  const { scene } = timeline;
  const k = ctx.canvas.width / frame.w;
  const p = story.palette;
  const cam = cameraAt(story, assets, timeline, tMs);
  const line = lineAt(timeline, tMs);

  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.globalAlpha = 1;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  const world = () => {
    ctx.translate(frame.w / 2, frame.h / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.cx, -cam.cy);
  };
  ctx.save();
  world();
  const preset = () => {
    if (tall) {
      const layer = backdropLayer(scene.backdrop, p, ctx.canvas.width * 1.1);
      if (!timeline.prelude) ctx.drawImage(layer, 0, layer.height - 3, layer.width, 2, 0, H - 2, W, LIFT + 6);
      ctx.drawImage(layer, 0, 0, W, H);
      if (scene.backdrop === "rain") drawRain(ctx, timeline.reduced ? 0 : tMs, p);
    } else {
      paintScenery(ctx, scene.backdrop, p, W / 2 - frame.w / 2, frame.w, frame.top, k * 1.1, timeline.reduced ? 0 : tMs);
    }
  };
  if (!scene.painting || timeline.prelude) preset();
  else {
    // A painting that arrived late fades in over the preset it replaces.
    const fade = timeline.fadeBackdrop && !timeline.reduced ? clamp01(tMs / 700) : 1;
    if (fade < 1) preset();
    ctx.save();
    ctx.globalAlpha = fade;
    const left = tall ? 0 : W / 2 - frame.w / 2 - 24;
    const width = tall ? W : frame.w + 48;
    const layer = paintingLayer(scene.painting, p, left, width, k * 1.1);
    ctx.drawImage(layer, 0, layer.height - 3, layer.width, 2, left, H - 2, width, LIFT + 6);
    ctx.drawImage(layer, left, 0, width, H);
    ctx.restore();
    if (scene.backdrop === "rain") {
      for (let i = Math.floor(left / W); i <= Math.floor((left + width) / W); i++) {
        ctx.save();
        ctx.translate(i * W, 0);
        drawRain(ctx, timeline.reduced ? 0 : tMs, p);
        ctx.restore();
      }
    }
  }
  const places = [...scene.place].sort((a, b) => a.z - b.z);
  const asker = timeline.question?.asker;
  // A live cast: a soft pool of light in the speaker's own colour.
  const talking = line && !asker ? places.find((q) => q.ref === line.who) : undefined;
  if (talking && line) {
    const fade = timeline.reduced ? 1 : clamp01((tMs - line.startMs) / 260) * clamp01((line.endMs - tMs) / 200);
    ctx.save();
    ctx.globalAlpha = 0.55 * fade;
    ctx.translate(talking.x + (timeline.reduced ? 0 : talking.travel * easeInOut(clamp01(tMs / Math.max(1, timeline.durationMs)))), talking.y);
    ctx.scale(1, 0.24);
    const spot = ctx.createRadialGradient(0, 0, 6, 0, 0, 86);
    spot.addColorStop(0, speakerOf(story, line.who).color);
    spot.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = spot;
    ctx.beginPath();
    ctx.arc(0, 0, 86, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  for (const place of places) if (place.ref !== asker) drawPlacement(ctx, story, assets, timeline, tMs, place, line);
  ctx.restore();

  if (asker) {
    // The house lights go down on everyone but the asker.
    ctx.fillStyle = `rgba(8,5,14,${0.25 * (timeline.reduced ? 1 : clamp01(tMs / 500))})`;
    ctx.fillRect(0, 0, frame.w, frame.h);
    const place = places.find((q) => q.ref === asker);
    if (place) {
      ctx.save();
      world();
      drawPlacement(ctx, story, assets, timeline, tMs, place, line);
      ctx.restore();
    }
  }
  if (timeline.mood && !timeline.prelude) drawAtmosphere(ctx, timeline.mood, timeline.moodFrom, frame, tMs, timeline.reduced);
  if (timeline.tone === "safe") {
    const sweep = timeline.reduced ? 0.5 : easeInOut(tMs / 1600);
    const reach = Math.max(420, frame.w * 1.1);
    const g = ctx.createRadialGradient(frame.w * sweep, 60, 20, frame.w * sweep, 60, reach);
    g.addColorStop(0, "rgba(255,190,110,0.30)");
    g.addColorStop(1, "rgba(255,190,110,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, frame.w, frame.h);
  } else if (timeline.tone === "unsafe") {
    ctx.fillStyle = `rgba(60,90,150,${0.13 * (timeline.reduced ? 1 : clamp01(tMs / 900))})`;
    ctx.fillRect(0, 0, frame.w, frame.h);
  }
  if (timeline.prelude) drawPrelude(ctx, timeline, tMs);
  if (timeline.question?.thinkingFrom !== undefined && asker) {
    const place = places.find((q) => q.ref === asker);
    if (place) {
      const head = headOf(story, assets, place);
      const hx = (head.x - cam.cx) * cam.zoom + frame.w / 2;
      const hy = (head.y - cam.cy) * cam.zoom + frame.h / 2 - 24;
      roundRect(ctx, hx - 34, hy - 18, 68, 32, 16);
      ctx.fillStyle = p.light;
      ctx.fill();
      ctx.strokeStyle = p.ink;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = p.ink;
      for (let i = 0; i < 3; i++) {
        const b = timeline.reduced ? 0 : Math.max(0, Math.sin((tMs - timeline.question.thinkingFrom) / 210 - i * 0.8)) * 5;
        ctx.beginPath();
        ctx.arc(hx - 16 + i * 16, hy - 2 - b, 4.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  if (line && timeline.captions) drawCaption(ctx, story, assets, timeline, tMs, cam, line);
  if (timeline.confettiFrom !== undefined && !timeline.reduced) drawConfetti(ctx, tMs - timeline.confettiFrom, frame);
}

/** One drawing alone in a square. Used by cast chips, the queue and the hero check. */
export function drawAssetSquare(
  ctx: Ctx,
  prepared: PreparedAsset,
  palette: Palette,
  opts: { since?: number; tMs?: number; still?: boolean; background?: string },
) {
  const size = ctx.canvas.width;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, size, size);
  if (opts.background) {
    ctx.fillStyle = opts.background;
    ctx.fillRect(0, 0, size, size);
  }
  const box = assetBox(prepared.asset, size);
  ctx.save();
  ctx.translate(box.x, box.y);
  ctx.scale(box.scale, box.scale);
  drawFigure(ctx, prepared, palette, {
    tMs: opts.tMs ?? 0,
    since: opts.since ?? -PRESENT,
    emotion: "happy",
    open: 0,
    still: opts.still ?? true,
  });
  ctx.restore();
}
