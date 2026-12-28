/** Plays the finished story onto a canvas of its own and records it. Real time, in the browser. */
import { draw } from "../render/draw";
import { clearLayoutCache } from "../render/layout";
import { EXPORT_SIZE } from "../format";
import type { ExportDoc } from "./model";
import { canvasOf, drawChoice, loadFonts } from "./visual";

const TYPES = [
  "video/mp4;codecs=avc1.42E01F,mp4a.40.2",
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
  "video/mp4",
];

export function videoType(): string | null {
  if (typeof MediaRecorder === "undefined" || typeof HTMLCanvasElement === "undefined" || !("captureStream" in HTMLCanvasElement.prototype)) return null;
  return TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? null;
}

export const videoExt = () => (videoType()?.startsWith("video/mp4") ? "mp4" : "webm");

/** Extras the story reel adds around the same recording. The plain video export passes none. */
export interface Dressing {
  intro?: { ms: number; draw: (ctx: CanvasRenderingContext2D) => void };
  outro?: { ms: number; draw: (ctx: CanvasRenderingContext2D) => void };
  /** Painted over every story frame, such as a watermark. */
  overlay?: (ctx: CanvasRenderingContext2D) => void;
  bitrate?: number;
}

/** `audio` must be created inside the tap that asked for the video. This closes it. */
export async function recordVideo(doc: ExportDoc, audio: AudioContext, signal: AbortSignal, onProgress: (pct: number) => void, dress: Dressing = {}): Promise<Blob> {
  const type = videoType();
  if (!type) throw new Error("video not supported");
  let timer: ReturnType<typeof setInterval> | undefined;
  let recorder: MediaRecorder | null = null;
  let stream: MediaStream | null = null;
  let visibility: (() => void) | null = null;
  try {
    await loadFonts(doc);
    clearLayoutCache();
    await audio.resume().catch(() => undefined);
    signal.throwIfAborted();
    const { canvas, ctx } = canvasOf(EXPORT_SIZE[doc.aspect].w, EXPORT_SIZE[doc.aspect].h);
    const introMs = dress.intro?.ms ?? 0;
    const totalMs = introMs + doc.totalMs + (dress.outro?.ms ?? 0);
    const frame = (at: number) => {
      if (at < introMs) return dress.intro!.draw(ctx);
      if (dress.outro && at >= introMs + doc.totalMs) return dress.outro.draw(ctx);
      story(at - introMs);
      dress.overlay?.(ctx);
    };
    const story = (t: number) => {
      const part = doc.parts.findLast((p) => t >= p.startMs) ?? doc.parts[0];
      const local = t - part.startMs;
      if (part.id === "choice") {
        draw(ctx, doc.story, doc.assets, { ...part.timeline, captions: false }, part.durationMs);
        drawChoice(ctx, doc, part.cues[0].text);
        return;
      }
      const last = part === doc.parts[doc.parts.length - 1];
      const confettiFrom = last && doc.verdict === "safe" ? part.cues[part.cues.length - 1]?.endMs - part.startMs : undefined;
      draw(ctx, doc.story, doc.assets, { ...part.timeline, confettiFrom }, local);
    };
    frame(0);

    stream = canvas.captureStream(30);
    const out = audio.createMediaStreamDestination();
    const voiced = doc.parts.flatMap((p) => p.cues).filter((c) => c.clip);
    if (voiced.length && audio.state === "running") out.stream.getAudioTracks().forEach((track) => stream!.addTrack(track));
    recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: dress.bitrate ?? 3_000_000 });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const stopped = new Promise<void>((resolve, reject) => {
      recorder!.onstop = () => resolve();
      recorder!.onerror = () => reject(new Error("recording failed"));
    });
    stopped.catch(() => undefined);

    const base = audio.currentTime + 0.15;
    for (const cue of voiced) {
      const source = audio.createBufferSource();
      source.buffer = cue.clip!.buffer;
      source.connect(out);
      source.start(base + (introMs + cue.startMs) / 1000);
    }
    // The sound clock drives the picture, so the two cannot drift. With no sound, the wall clock does.
    const sound = audio.state === "running";
    let wall = performance.now() + 150;
    let hiddenAt = 0;
    const now = () => (sound ? (audio.currentTime - base) * 1000 : performance.now() - wall);
    // A hidden tab is throttled, so recording waits until it is looked at again.
    visibility = () => {
      if (!recorder || recorder.state === "inactive") return;
      if (document.hidden) {
        recorder.pause();
        hiddenAt = performance.now();
        void audio.suspend();
      } else if (recorder.state === "paused") {
        wall += performance.now() - hiddenAt;
        void audio.resume();
        recorder.resume();
      }
    };
    document.addEventListener("visibilitychange", visibility);
    recorder.start(1000);
    visibility();

    await new Promise<void>((resolve, reject) => {
      timer = setInterval(() => {
        if (signal.aborted) return reject(new DOMException("cancelled", "AbortError"));
        if (document.hidden) return;
        const t = Math.max(0, now());
        frame(Math.min(t, totalMs - 1));
        onProgress(Math.min(99, Math.floor((t / totalMs) * 100)));
        if (t >= totalMs) resolve();
      }, 1000 / 30);
    });
    recorder.stop();
    await stopped;
    if (!chunks.length) throw new Error("nothing was recorded");
    return new Blob(chunks, { type: type.split(";")[0] });
  } finally {
    clearInterval(timer);
    if (visibility) document.removeEventListener("visibilitychange", visibility);
    if (recorder && recorder.state !== "inactive") recorder.stop();
    stream?.getTracks().forEach((t) => t.stop());
    void audio.close().catch(() => undefined);
    // The live stage measures its own captions again.
    clearLayoutCache();
  }
}
