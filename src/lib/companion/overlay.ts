/** Which companion layer is open over the stage. */
import { useSyncExternalStore } from "react";

export type Overlay = { kind: "green"; who: string | null } | { kind: "addaa" } | null;
let current: Overlay = null;
const listeners = new Set<() => void>();
export const overlay = {
  open(next: Overlay) {
    current = next;
    listeners.forEach((l) => l());
  },
  close: () => overlay.open(null),
};
export const useOverlay = () =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    () => current,
    () => null,
  );
