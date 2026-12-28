import { useEffect } from "react";
import { engine, useApp } from "../state/engine";
import { useHasApiKey } from "./useHasApiKey";

/** True when live Sarvam calls can work: the visitor's key, or one on the server. */
export function useKeyReady(): boolean {
  const own = useHasApiKey();
  const { sampleServer, remaining } = useApp();
  return own || (!sampleServer && remaining !== null);
}

/** The stage waits while a studio dialog is open, and carries on when it closes. */
export function usePauseStage() {
  useEffect(() => {
    const stop = engine.canPause && !engine.get().paused;
    if (stop) engine.togglePlay();
    return () => {
      if (stop && engine.get().paused) engine.togglePlay();
    };
  }, []);
}
