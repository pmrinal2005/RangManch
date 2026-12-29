/** Small calls and playback for the companion features. */
import { z } from "zod";
import { ApiError, call } from "../api";

export function base64Bytes(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}
export function blobBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function post<T extends z.ZodType>(path: string, body: Record<string, unknown> | FormData, schema: T, signal?: AbortSignal, timeoutMs = 45_000): Promise<z.infer<T>> {
  return call(path, body, schema, { signal: signal ?? new AbortController().signal, timeoutMs });
}

export async function transcribe(audio: Blob): Promise<string> {
  const form = new FormData();
  form.set("audio", audio, audio.type.includes("mp4") ? "clip.m4a" : "clip.webm");
  return (await post("stt", form, z.object({ text: z.string() }))).text.trim();
}

export async function sayBytes(body: Record<string, unknown>, signal?: AbortSignal): Promise<ArrayBuffer> {
  return base64Bytes((await post("say", body, z.object({ audioBase64: z.string() }), signal, 30_000)).audioBase64);
}

/** Three different failures, never confused with one another. */
export function honest(e: unknown): string {
  const kind = e instanceof ApiError ? e.kind : "network";
  if (kind === "need-key") return "Add your Sarvam API key to use this (the key button is in the menu).";
  if (kind === "network") return "Couldn't reach the server. Check your connection and try again.";
  if (kind === "quota") return "Today's shared voice and story limit is used up. Add your own key, or come back tomorrow.";
  if (kind === "busy") return "Sarvam is busy (rate limited). Wait a moment and try again.";
  if (kind === "bad-request") return "That couldn't be used. Try saying it another way.";
  return "The generation service failed. Please try again.";
}

/** One voice at a time, apart from the stage's own audio. */
export class VoiceOut {
  private el: HTMLAudioElement | null = null;
  private url = "";
  private done: (() => void) | null = null;
  muted = false;

  /** False when the browser wants a tap first; resume() then plays it. */
  async play(data: ArrayBuffer, onEnd: () => void): Promise<boolean> {
    this.stop();
    this.url = URL.createObjectURL(new Blob([data], { type: "audio/mpeg" }));
    const el = new Audio(this.url);
    el.muted = this.muted;
    this.el = el;
    this.done = onEnd;
    el.onended = el.onerror = () => {
      if (this.el === el) this.done?.();
    };
    try {
      await el.play();
      return true;
    } catch {
      return false;
    }
  }
  pause() {
    this.el?.pause();
  }
  resume() {
    void this.el?.play().catch(() => undefined);
  }
  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.el) this.el.muted = muted;
  }
  stop() {
    this.done = null;
    if (this.el) {
      this.el.pause();
      this.el = null;
    }
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = "";
  }
}
