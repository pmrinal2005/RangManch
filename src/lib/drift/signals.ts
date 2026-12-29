/**
 * What the interface tells the Akshara Drift background. A plain mutable store:
 * the canvas reads it once per frame, so nothing here re-renders React.
 */
export interface DriftSignals {
  /** The composer mic is open: letters gather towards it. */
  listening: boolean;
  /** The composer is on its Safety drill tab. */
  drillTab: boolean;
  /** The page is the drill workspace or a story stage. */
  calmRoute: boolean;
}

export const driftSignals: DriftSignals = { listening: false, drillTab: false, calmRoute: false };

const listeners = new Set<() => void>();

export function setDriftSignal(patch: Partial<DriftSignals>) {
  Object.assign(driftSignals, patch);
  listeners.forEach((l) => l());
}

export function onDriftSignal(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Drill and story playback slow the drift and soften the hover. */
export const isCalmPath = (path: string) => /^\/(drill|story|showcase)(\/|$)/.test(path);
