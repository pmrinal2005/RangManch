/** Which studio layer is open. One of each in the whole app, so nothing can be started twice. */
import { useSyncExternalStore } from "react";

export type Layer = "voices" | "reel" | null;
let layer: Layer = null;
const listeners = new Set<() => void>();
export function openLayer(next: Layer) {
  if (next === layer) return;
  layer = next;
  listeners.forEach((l) => l());
}
export const useLayer = () =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    () => layer,
    () => null,
  );
