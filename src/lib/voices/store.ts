/**
 * "Apni Awaaz" voices known to this browser: only an id, a name and a signature.
 * The recording itself is never kept here. Which character speaks in which voice
 * lasts for the visit; the narrator choice is remembered.
 */
import { useSyncExternalStore } from "react";
import type { Lang } from "../contracts";

export interface MyVoice {
  id: string;
  name: string;
  /** Proof for the server that this browser made the voice (shared key only). */
  token: string;
  /** Whose Sarvam workspace holds it: the visitor's own key, or the site's. */
  owner: "own" | "server";
  language: Lang;
  createdAt: number;
}

export interface VoiceState {
  voices: MyVoice[];
  narrator: string | null;
  /** Character id -> voice id. */
  cast: Record<string, string>;
}

const KEY = "rm-voices";
const empty: VoiceState = { voices: [], narrator: null, cast: {} };
let current: VoiceState | null = null;
const listeners = new Set<() => void>();

function read(): VoiceState {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<VoiceState>;
    const voices = (Array.isArray(raw.voices) ? raw.voices : []).filter((v) => v && typeof v.id === "string" && typeof v.name === "string");
    return { voices, narrator: voices.some((v) => v.id === raw.narrator) ? (raw.narrator as string) : null, cast: {} };
  } catch {
    return empty;
  }
}

function write(next: VoiceState) {
  current = next;
  try {
    localStorage.setItem(KEY, JSON.stringify({ voices: next.voices, narrator: next.narrator }));
  } catch {
    // Private windows may refuse. The voices still work for this visit.
  }
  listeners.forEach((l) => l());
}

export const myVoices = {
  get(): VoiceState {
    if (typeof window === "undefined") return empty;
    current ??= read();
    return current;
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => void listeners.delete(fn);
  },
  add(voice: MyVoice) {
    const s = myVoices.get();
    write({ ...s, voices: [...s.voices.filter((v) => v.id !== voice.id), voice] });
  },
  remove(id: string) {
    const s = myVoices.get();
    write({ voices: s.voices.filter((v) => v.id !== id), narrator: s.narrator === id ? null : s.narrator, cast: Object.fromEntries(Object.entries(s.cast).filter(([, v]) => v !== id)) });
  },
  setNarrator(id: string | null) {
    const s = myVoices.get();
    if (s.narrator !== id) write({ ...s, narrator: id });
  },
  setCast(character: string, id: string | null) {
    const s = myVoices.get();
    const cast = { ...s.cast };
    if (id) cast[character] = id;
    else delete cast[character];
    write({ ...s, cast });
  },
  /** Character choices belong to one story. */
  clearCast() {
    const s = myVoices.get();
    if (Object.keys(s.cast).length) write({ ...s, cast: {} });
  },
  /** The custom voice for a line spoken by `who`, or null for the standard cast. */
  voiceFor(who: string): MyVoice | null {
    const s = myVoices.get();
    const id = who === "narrator" ? s.narrator : s.cast[who];
    return id ? (s.voices.find((v) => v.id === id) ?? null) : null;
  },
};

export const useMyVoices = () => useSyncExternalStore(myVoices.subscribe, myVoices.get, () => empty);
