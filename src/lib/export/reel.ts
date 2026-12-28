/** The finished story as a 9:16 reel: title card, the stage performance with its moods and camera, end card. */
import { FRAMES } from "../format";
import { stageFont } from "../fonts";
import { draw } from "../render/draw";
import { layoutText, roundRect } from "../render/layout";
import { cameraFor, moodOf, type Mood } from "../story/mood";
import { buildDoc, type ExportDoc, type ExportSnapshot } from "./model";
import { recordVideo, videoExt } from "./video";

export interface ReelOptions {
  captions: boolean;
  cards: boolean;
}

export interface Reel {
  blob: Blob;
  ext: string;
  seconds: number;
  /** Distinct voices, so the dubbing studio can keep them apart. */
  speakers: number;
  voiced: number;
  silent: number;
}

const INTRO_MS = 2200;
const OUTRO_MS = 2400;
const F = FRAMES["9:16"];

export function reelDoc(snap: ExportSnapshot, options: ReelOptions): ExportDoc {
  const doc = buildDoc({ ...snap, aspect: "9:16" });
  let before: Mood | undefined;
  for (const part of doc.parts) {
    if (part.id === "choice") {
      part.timeline = { ...part.timeline, gentle: true };
      continue;
    }
    const mood = moodOf(part.scene, doc.mode, part.id, doc.verdict);
    part.timeline = { ...part.timeline, mood, moodFrom: before ?? mood, camera: cameraFor(part.scene, doc.mode, part.id, mood), gentle: true, captions: options.captions && part.timeline.captions };
    before = mood;
  }
  return doc;
}

const scale = (ctx: CanvasRenderingContext2D) => {
  const k = ctx.canvas.width / F.w;
  ctx.setTransform(k, 0, 0, k, 0, 0);
};

/** Centred, wrapped text. Returns the height used. */
function words(ctx: CanvasRenderingContext2D, doc: ExportDoc, text: string, size: number, weight: number, y: number, color = "#fff7ec"): number {
  const font = `${weight} ${size}px ${stageFont(doc.language)}`;
  const block = layoutText(ctx, text, font, size, F.w - 64);
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  block.lines.forEach((l, i) => ctx.fillText(l, F.w / 2, y + block.lineHeight * (i + 0.5)));
  return block.height;
}

function card(ctx: CanvasRenderingContext2D, doc: ExportDoc, part: ExportDoc["parts"][number], at: number, ending: boolean) {
  draw(ctx, doc.story, doc.assets, { ...part.timeline, captions: false, question: undefined, camera: undefined }, at);
  scale(ctx);
  ctx.fillStyle = "rgba(26,16,34,0.72)";
  ctx.fillRect(0, 0, F.w, F.h);
  // A proscenium arch in the story's accent colour.
  ctx.strokeStyle = doc.story.palette.secondary;
  ctx.lineWidth = 4;
  roundRect(ctx, 18, 18, F.w - 36, F.h - 36, 26);
  ctx.stroke();
  let y = ending ? 228 : 190;
  if (ending) y += words(ctx, doc, "✦", 30, 700, y - 52, doc.story.palette.secondary) - 24;
  y += words(ctx, doc, doc.title, 32, 800, y) + 18;
  if (ending) y += words(ctx, doc, "Made with Rangmanch", 18, 700, y, doc.story.palette.secondary) + 14;
  else if (doc.brief !== doc.title) y += words(ctx, doc, doc.brief, 17, 500, y) + 18;
  if (doc.notice) words(ctx, doc, doc.notice, 14, 700, Math.min(y + 8, F.h - 96));
}

/** `audio` must be created inside the tap. It is closed when the recording ends. */
export async function recordReel(doc: ExportDoc, options: ReelOptions, audio: AudioContext, signal: AbortSignal, onProgress: (pct: number) => void): Promise<Reel> {
  const first = doc.parts[0];
  const last = doc.parts[doc.parts.length - 1];
  const cues = doc.parts.flatMap((p) => p.cues).filter((c) => c.lineId !== "choice");
  const voiced = cues.filter((c) => c.clip);
  const ext = videoExt();
  const blob = await recordVideo(doc, audio, signal, onProgress, {
    ...(options.cards
      ? {
          intro: { ms: INTRO_MS, draw: (ctx: CanvasRenderingContext2D) => card(ctx, doc, first, 900, false) },
          outro: { ms: OUTRO_MS, draw: (ctx: CanvasRenderingContext2D) => card(ctx, doc, last, last.durationMs, true) },
        }
      : {}),
    overlay: (ctx) => {
      scale(ctx);
      ctx.save();
      ctx.font = "700 11px system-ui, sans-serif";
      ctx.textAlign = "right";
      ctx.textBaseline = "top";
      ctx.shadowColor = "rgba(0,0,0,0.7)";
      ctx.shadowBlur = 4;
      ctx.fillStyle = "rgba(255,247,236,0.82)";
      ctx.fillText("Made with Rangmanch", F.w - 10, 8);
      ctx.restore();
    },
    bitrate: 2_000_000,
  });
  return {
    blob,
    ext,
    seconds: (doc.totalMs + (options.cards ? INTRO_MS + OUTRO_MS : 0)) / 1000,
    speakers: Math.max(1, Math.min(10, new Set(voiced.map((c) => c.speaker ?? "narrator")).size)),
    voiced: voiced.length,
    silent: cues.length - voiced.length,
  };
}
