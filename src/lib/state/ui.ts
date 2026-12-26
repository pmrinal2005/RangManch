"use client";
import { useEffect, useSyncExternalStore } from "react";
import { SIDE_KEY } from "./boot";

/** Small bits of interface state that live outside React: no story data here. */

/* ---------- sidebar ---------- */

export type Side = "expanded" | "collapsed";
const isStage = (path: string) => /^\/(story|showcase|drill)(\/|$)/.test(path);

let path = "/";
let pref: Side | null = null;
/** A manual toggle on a stage screen wins over the automatic collapse. */
let stageChoice: Side | null = null;
let shown: Side = "expanded";
const sideListeners = new Set<() => void>();

/** The boot script in boot.ts makes the same choice before the first paint. */
function effective(): Side {
  if (isStage(path)) return stageChoice ?? "collapsed";
  return pref ?? (window.innerWidth >= 1280 ? "expanded" : "collapsed");
}
function applySide() {
  const next = effective();
  document.documentElement.dataset.side = next;
  if (next === shown) return;
  shown = next;
  sideListeners.forEach((l) => l());
}

export const sidebar = {
  sync(pathname: string) {
    path = pathname;
    try {
      const saved = localStorage.getItem(SIDE_KEY);
      pref = saved === "expanded" || saved === "collapsed" ? saved : null;
    } catch {
      pref = null;
    }
    applySide();
  },
  toggle() {
    const next: Side = effective() === "expanded" ? "collapsed" : "expanded";
    if (isStage(path)) stageChoice = next;
    else {
      pref = next;
      try {
        localStorage.setItem(SIDE_KEY, next);
      } catch {
        // The choice still holds for this visit.
      }
    }
    applySide();
  },
  resize: () => applySide(),
};

export function useSide(): Side {
  return useSyncExternalStore(
    (fn) => {
      sideListeners.add(fn);
      return () => sideListeners.delete(fn);
    },
    () => shown,
    () => "expanded",
  );
}

/* ---------- which part of Home is on screen ---------- */

export type Section = "home" | "showcases" | "how" | "drill";
let section: Section = "home";
const sectionListeners = new Set<() => void>();
export function setSection(next: Section) {
  if (next === section) return;
  section = next;
  sectionListeners.forEach((l) => l());
}
export function useSection(): Section {
  return useSyncExternalStore(
    (fn) => {
      sectionListeners.add(fn);
      return () => sectionListeners.delete(fn);
    },
    () => section,
    () => "home",
  );
}

/* ---------- messages to the composer, from anywhere ---------- */

export type ComposerAsk = { kind: "mic" } | { kind: "type"; text: string };
let waiting: ComposerAsk | null = null;
const composers = new Set<(ask: ComposerAsk) => void>();

/** Held until the composer mounts, so it also works from another page. */
export function askComposer(ask: ComposerAsk) {
  if (composers.size) composers.forEach((c) => c(ask));
  else waiting = ask;
}
export function onComposerAsk(fn: (ask: ComposerAsk) => void): () => void {
  composers.add(fn);
  if (waiting) {
    const ask = waiting;
    waiting = null;
    fn(ask);
  }
  return () => {
    composers.delete(fn);
  };
}

/* ---------- one moving preview at a time ---------- */

const claims: string[] = [];
const claimListeners = new Set<() => void>();
const tell = () => claimListeners.forEach((l) => l());

/** True while it is this preview's turn to move. The newest claim wins. */
export function usePreviewTurn(id: string, wants: boolean): boolean {
  const mine = useSyncExternalStore(
    (fn) => {
      claimListeners.add(fn);
      return () => claimListeners.delete(fn);
    },
    () => claims[claims.length - 1] === id,
    () => false,
  );
  useEffect(() => {
    if (!wants) return;
    claims.push(id);
    tell();
    return () => {
      const at = claims.lastIndexOf(id);
      if (at >= 0) claims.splice(at, 1);
      tell();
    };
  }, [id, wants]);
  return wants && mine;
}
