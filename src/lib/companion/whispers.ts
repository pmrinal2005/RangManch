/** Stage Whispers: private cues per character, kept in memory for the current run only. */
import { useSyncExternalStore } from "react";

export const CUE_MAX = 160;

export interface Whisper {
  cue: string;
  status: "armed" | "played";
  /** Stays armed after it has been acted on. */
  keep: boolean;
  name: string;
  /** What the director noticed once it played. */
  nod?: string;
}
export interface WhisperState {
  cards: Record<string, Whisper>;
  /** Every cue ever slipped to a character this run, for their own memory only. */
  secrets: Record<string, string[]>;
  weaving: boolean;
}

const empty: WhisperState = { cards: {}, secrets: {}, weaving: false };
let state = empty;
const listeners = new Set<() => void>();
const set = (next: WhisperState) => {
  state = next;
  listeners.forEach((l) => l());
};

export const whispers = {
  get: () => state,
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => void listeners.delete(fn);
  },
  reset() {
    if (state !== empty) set(empty);
  },
  /** Blank cues are ignored; long ones are trimmed to the limit. */
  seal(who: string, name: string, raw: string, keep: boolean): boolean {
    const cue = raw.replace(/\s+/g, " ").trim().slice(0, CUE_MAX);
    if (!cue) return false;
    set({ ...state, cards: { ...state.cards, [who]: { cue, keep, name, status: "armed" } } });
    return true;
  },
  clear(who: string) {
    const cards = { ...state.cards };
    delete cards[who];
    set({ ...state, cards });
  },
  armed: () => Object.entries(state.cards).filter(([, w]) => w.status === "armed").map(([who, w]) => ({ who, name: w.name, cue: w.cue })),
  played(acted: { who: string; cue: string; nod: string }[]) {
    const cards = { ...state.cards };
    const secrets = { ...state.secrets };
    for (const a of acted) {
      const card = cards[a.who];
      if (card && card.cue === a.cue) cards[a.who] = { ...card, status: card.keep ? "armed" : "played", nod: a.nod };
      secrets[a.who] = [...new Set([...(secrets[a.who] ?? []), a.cue])].slice(-6);
    }
    set({ ...state, cards, secrets });
  },
  setWeaving(weaving: boolean) {
    if (state.weaving !== weaving) set({ ...state, weaving });
  },
};

export const useWhispers = () => useSyncExternalStore(whispers.subscribe, whispers.get, () => empty);
