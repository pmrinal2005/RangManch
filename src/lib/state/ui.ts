"use client";
import { useEffect, useSyncExternalStore } from "react";

/** Small bits of interface state that live outside React: no story data here. */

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
