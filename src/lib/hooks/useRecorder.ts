"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { MAX_RECORD_MS, Recorder } from "../audio/recorder";

export type RecorderState = "idle" | "requesting" | "recording" | "processing";

/** Shared by the composer and the answer dock. */
export function useRecorder(on: { audio: (blob: Blob) => void; empty: () => void; denied: () => void; cancelled?: () => void }) {
  const [state, setState] = useState<RecorderState>("idle");
  const [secondsLeft, setSecondsLeft] = useState(MAX_RECORD_MS / 1000);
  const rec = useRef<Recorder | null>(null);
  const handlers = useRef(on);
  useEffect(() => {
    handlers.current = on;
  });

  useEffect(() => () => rec.current?.cancel(), []);
  useEffect(() => {
    if (state !== "recording") return;
    const id = setInterval(() => {
      const ms = rec.current?.elapsed() ?? 0;
      setSecondsLeft(Math.max(0, Math.ceil((MAX_RECORD_MS - ms) / 1000)));
    }, 150);
    return () => clearInterval(id);
  }, [state]);

  const start = useCallback(async () => {
    if (rec.current) return;
    const r = new Recorder();
    rec.current = r;
    setState("requesting");
    setSecondsLeft(MAX_RECORD_MS / 1000);
    const allowed = await r.open();
    if (rec.current !== r) return;
    if (!allowed) {
      rec.current = null;
      setState("idle");
      handlers.current.denied();
      return;
    }
    setState("recording");
    const result = await r.record();
    if (rec.current === r) rec.current = null;
    if (result.kind === "ok") {
      setState("processing");
      handlers.current.audio(result.blob);
      return;
    }
    setState("idle");
    if (result.kind === "empty") handlers.current.empty();
    else if (result.kind === "denied") handlers.current.denied();
    else handlers.current.cancelled?.();
  }, []);

  const stop = useCallback(() => rec.current?.stop(), []);
  /** Throws the recording away. */
  const cancel = useCallback(() => rec.current?.cancel(), []);
  const levels = useCallback((out: Float32Array) => {
    if (rec.current) rec.current.levels(out);
    else out.fill(0);
  }, []);
  const reset = useCallback(() => setState("idle"), []);
  return { state, secondsLeft, start, stop, cancel, levels, reset };
}
