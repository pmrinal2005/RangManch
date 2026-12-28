"use client";
import { useSyncExternalStore } from "react";

export type CaptionSize = "M" | "L" | "XL";
export interface Settings {
  sound: boolean;
  captions: boolean;
  captionSize: CaptionSize;
  reduceMotion: boolean;
  autoplayHero: boolean;
  /** Background soundscapes, separate from the voices. */
  ambience: boolean;
}

const KEY = "rm-settings";
const DEFAULTS: Settings = { sound: true, captions: true, captionSize: "M", reduceMotion: false, autoplayHero: true, ambience: true };
export const CAPTION_SCALE: Record<CaptionSize, number> = { M: 1, L: 1.18, XL: 1.36 };

let current: Settings | null = null;
const listeners = new Set<() => void>();

function read(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Settings>;
    const flag = (k: "sound" | "captions" | "reduceMotion" | "autoplayHero" | "ambience") => (typeof raw[k] === "boolean" ? raw[k] : DEFAULTS[k]);
    return {
      sound: flag("sound"),
      captions: flag("captions"),
      reduceMotion: flag("reduceMotion"),
      autoplayHero: flag("autoplayHero"),
      ambience: flag("ambience"),
      captionSize: raw.captionSize && raw.captionSize in CAPTION_SCALE ? raw.captionSize : DEFAULTS.captionSize,
    };
  } catch {
    return DEFAULTS;
  }
}

/** Choices that stay on this device. Read by the engine and by React. */
export const settings = {
  get(): Settings {
    if (typeof window === "undefined") return DEFAULTS;
    current ??= read();
    return current;
  },
  set(patch: Partial<Settings>) {
    current = { ...settings.get(), ...patch };
    try {
      localStorage.setItem(KEY, JSON.stringify(current));
    } catch {
      // Private windows may refuse. The choice still holds for this visit.
    }
    document.documentElement.dataset.motion = current.reduceMotion ? "reduce" : "";
    listeners.forEach((l) => l());
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
};

export function useSettings(): Settings {
  return useSyncExternalStore(settings.subscribe, settings.get, () => DEFAULTS);
}
