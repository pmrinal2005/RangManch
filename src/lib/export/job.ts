/** The one export in progress. Kept outside React so closing the panel does not lose it. */
import { useSyncExternalStore } from "react";
import { engine } from "../state/engine";
import { S } from "../strings";
import { zip } from "./binary";
import { buildDoc, fileName, type ExportDoc } from "./model";
import { BOM, toJson, toMarkdown, toSrt, toText, toVtt } from "./text";
import { recordVideo, videoExt } from "./video";
import { release } from "../render/lasting";
import { jpegOf, loadFonts, pictured, stillOf, toHtml, toPdf, voiceFile } from "./visual";

export const FORMATS = [
  { id: "pdf", name: "Illustrated storybook", ext: "PDF", note: "Pictures and script, ready to print" },
  { id: "html", name: "Offline web storybook", ext: "HTML", note: "One file with pictures and voices" },
  { id: "video", name: "Video", ext: "MP4 / WebM", note: "Captioned playback with voices" },
  { id: "md", name: "Script", ext: "Markdown", note: "Headings and speakers" },
  { id: "txt", name: "Plain text", ext: "TXT", note: "Just the words" },
  { id: "srt", name: "Subtitles", ext: "SRT", note: "Timed captions" },
  { id: "vtt", name: "Web subtitles", ext: "VTT", note: "Timed captions for web players" },
  { id: "json", name: "Story data", ext: "JSON", note: "Structured text and timings" },
  { id: "zip", name: "Everything bundle", ext: "ZIP", note: "Text, subtitles, pictures and audio" },
] as const;

export type Format = (typeof FORMATS)[number]["id"];

export interface JobState {
  running: Format | null;
  /** Video only. */
  progress: number;
  result: { ok: boolean; text: string } | null;
  /** Which story the result belongs to. */
  storyId: string | null;
}

const idle: JobState = { running: null, progress: 0, result: null, storyId: null };
let state = idle;
let abort: AbortController | null = null;
const listeners = new Set<() => void>();
const set = (patch: Partial<JobState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const useExportJob = () => useSyncExternalStore(subscribe, () => state, () => idle);
export const cancelExport = () => abort?.abort();

const blob = (text: string, type: string) => new Blob([text], { type: `${type};charset=utf-8` });

async function bundle(doc: ExportDoc): Promise<Blob> {
  const files: { name: string; data: Uint8Array | string }[] = [
    { name: "story.txt", data: BOM + toText(doc) },
    { name: "story.md", data: toMarkdown(doc) },
    { name: "story.json", data: toJson(doc) },
    { name: "subtitles.srt", data: BOM + toSrt(doc) },
    { name: "subtitles.vtt", data: toVtt(doc) },
    { name: "storybook.html", data: await toHtml(doc) },
  ];
  await loadFonts(doc);
  for (const part of pictured(doc)) {
    const still = stillOf(doc, part);
    files.push({ name: `images/${part.key}.jpg`, data: await jpegOf(still) });
    release(still);
  }
  let n = 0;
  for (const part of doc.parts) {
    for (const cue of part.cues) {
      const voice = voiceFile(cue);
      if (voice) files.push({ name: `audio/${String(++n).padStart(2, "0")}-${part.key}.${voice.ext}`, data: voice.data });
    }
  }
  return zip(files);
}

async function make(format: Format, doc: ExportDoc, audio: AudioContext | null, signal: AbortSignal): Promise<{ file: Blob; ext: string }> {
  switch (format) {
    case "pdf":
      return { file: await toPdf(doc), ext: "pdf" };
    case "html":
      return { file: blob(await toHtml(doc), "text/html"), ext: "html" };
    case "video": {
      if (!audio) throw new Error("no audio context");
      const ext = videoExt();
      return { file: await recordVideo(doc, audio, signal, (progress) => progress !== state.progress && set({ progress })), ext };
    }
    case "md":
      return { file: blob(toMarkdown(doc), "text/markdown"), ext: "md" };
    case "txt":
      return { file: blob(BOM + toText(doc), "text/plain"), ext: "txt" };
    case "srt":
      return { file: blob(BOM + toSrt(doc), "application/x-subrip"), ext: "srt" };
    case "vtt":
      return { file: blob(toVtt(doc), "text/vtt"), ext: "vtt" };
    case "json":
      return { file: blob(toJson(doc), "application/json"), ext: "json" };
    case "zip":
      return { file: await bundle(doc), ext: "zip" };
  }
}

function download(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Call straight from the click, so the browser allows the video's sound. */
export async function startExport(format: Format): Promise<void> {
  if (state.running) return;
  const snapshot = engine.exportSnapshot();
  if (!snapshot) return;
  const audio = format === "video" ? new AudioContext() : null;
  const control = (abort = new AbortController());
  const storyId = snapshot.story.id;
  set({ running: format, progress: 0, result: null, storyId });
  // Leaving the story stops a recording of it.
  const unwatch = engine.subscribe(() => engine.get().story?.id !== storyId && control.abort());
  try {
    // Let the button show that it is busy before heavy drawing starts.
    await new Promise((r) => setTimeout(r, 60));
    const doc = buildDoc(snapshot);
    const { file, ext } = await make(format, doc, audio, control.signal);
    if (control.signal.aborted) return set({ running: null });
    const name = fileName(doc, ext);
    download(file, name);
    set({ running: null, result: { ok: true, text: S.export.done(name) } });
    engine.toast(S.export.done(name));
  } catch (e) {
    if (control.signal.aborted) return set({ running: null });
    console.warn("[rangmanch] export failed:", e);
    set({ running: null, result: { ok: false, text: S.export.failed } });
    engine.toast(S.export.failed, "error");
  } finally {
    unwatch();
    if (audio && audio.state !== "closed") void audio.close().catch(() => undefined);
  }
}
