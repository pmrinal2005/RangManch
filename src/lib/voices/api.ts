/** Calls for cloned voices. Plain fetches: a voice problem must never stop a story or pop a dialog. */
import { useSyncExternalStore } from "react";
import type { Lang } from "../contracts";
import { getApiKey } from "../storage/apiKey";
import { myVoices, type MyVoice } from "./store";

export class VoiceError extends Error {
  constructor(
    public code: string,
    public detail = "",
  ) {
    super(code);
  }
}

export const VOICE_PROBLEMS: Record<string, string> = {
  "need-key": "Add your Sarvam API key to use your own voice.",
  "bad-key": "Sarvam rejected the API key. Check it and try again.",
  "no-access": "This Sarvam key does not have voice cloning switched on.",
  slots: "This Sarvam account has no free voice slots. Delete a voice you no longer need and try again.",
  quota: "Today's shared limit for voices is used up. Add your own Sarvam key, or come back tomorrow.",
  busy: "Sarvam is busy. Wait a moment and try again.",
  consent: "Please confirm you have permission to use this voice.",
  rejected: "The clip was not clear enough. Record 10 to 15 seconds in a quiet place, one person only.",
  "not-yours": "This voice belongs to another browser or key.",
  gone: "That voice no longer exists.",
  network: "Could not reach the server. Check your connection and try again.",
  unavailable: "The voice service is not answering right now. Please try again.",
};
export const voiceProblem = (e: unknown) => VOICE_PROBLEMS[e instanceof VoiceError ? e.code : "network"] ?? VOICE_PROBLEMS.unavailable;

const keyHeader = (send: boolean): Record<string, string> => (send && getApiKey() ? { "x-sarvam-key": getApiKey() } : {});

async function send<T>(url: string, init: RequestInit, timeoutMs: number, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs) });
  } catch {
    throw new VoiceError("network");
  }
  const body = (await res.json().catch(() => ({}))) as { error?: string; detail?: string };
  if (!res.ok) throw new VoiceError(res.status === 402 ? "quota" : res.status === 429 ? "busy" : (body.error ?? "unavailable"), body.detail);
  return body as T;
}

/** A shared-key voice is spoken with the shared key, even if the visitor has since added their own. */
function headersFor(voice: MyVoice): Record<string, string> {
  if (voice.owner === "own" && !getApiKey()) throw new VoiceError("need-key");
  return keyHeader(voice.owner === "own");
}

export async function speakCloned(voice: MyVoice, text: string, language: Lang, signal?: AbortSignal): Promise<ArrayBuffer> {
  const { audioBase64 } = await send<{ audioBase64: string }>(
    "/api/voices/speak",
    { method: "POST", headers: { ...headersFor(voice), "content-type": "application/json" }, body: JSON.stringify({ voiceId: voice.id, token: voice.token, language, text }) },
    25_000,
    signal,
  );
  const bin = atob(audioBase64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

export async function deleteVoice(voice: MyVoice): Promise<void> {
  try {
    await send("/api/voices", { method: "DELETE", headers: { ...headersFor(voice), "content-type": "application/json" }, body: JSON.stringify({ voiceId: voice.id, token: voice.token }) }, 30_000);
  } catch (e) {
    if (!(e instanceof VoiceError && e.code === "gone")) throw e;
  }
  myVoices.remove(voice.id);
}

/* ---------- creating: one at a time, and it survives the dialog closing ---------- */

export interface Creation {
  name: string | null;
  made: MyVoice | null;
  error: string | null;
}
const idle: Creation = { name: null, made: null, error: null };
let creation = idle;
const listeners = new Set<() => void>();
const set = (next: Creation) => {
  creation = next;
  listeners.forEach((l) => l());
};
export const useCreation = () =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    () => creation,
    () => idle,
  );
export const clearCreation = () => !creation.name && set(idle);

export async function createVoice(clip: Blob, name: string, language: Lang): Promise<boolean> {
  if (creation.name) return false; // already on its way
  set({ name, made: null, error: null });
  const form = new FormData();
  form.set("file", clip, "reference.wav");
  form.set("name", name);
  form.set("language", language);
  form.set("consent", "yes");
  try {
    const res = await send<{ voiceId: string; token: string; owner: "own" | "server" }>("/api/voices", { method: "POST", headers: keyHeader(true), body: form }, 60_000);
    const made: MyVoice = { id: res.voiceId, token: res.token, owner: res.owner, name, language, createdAt: Date.now() };
    myVoices.add(made);
    set({ name: null, made, error: null });
    return true;
  } catch (e) {
    const why = e instanceof VoiceError && e.code === "rejected" && e.detail ? `${voiceProblem(e)} (${e.detail})` : voiceProblem(e);
    set({ name: null, made: null, error: why });
    return false;
  }
}
