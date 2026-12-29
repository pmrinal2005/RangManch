"use client";
/** Tap to speak, tap again to finish. The words come back as text; nothing is stored. */
import { Mic, Square } from "lucide-react";
import { useState } from "react";
import { honest, transcribe } from "@/lib/companion/api";
import { useRecorder } from "@/lib/hooks/useRecorder";
import { engine } from "@/lib/state/engine";
import { cx } from "../common/Button";

export function MicInput({ onText, onStatus, onStart, className, send }: { onText: (text: string) => void; onStatus: (note: string) => void; onStart?: () => void; className?: string; send?: (blob: Blob) => void }) {
  const [working, setWorking] = useState(false);
  const rec = useRecorder({
    audio: (blob) => {
      engine.hush(false);
      if (send) {
        rec.reset();
        return send(blob);
      }
      setWorking(true);
      onStatus("Writing down what you said…");
      transcribe(blob)
        .then((t) => {
          if (t) {
            onStatus("");
            onText(t);
          } else onStatus("I didn't catch any words. Please try again.");
        })
        .catch((e) => onStatus(honest(e)))
        .finally(() => {
          setWorking(false);
          rec.reset();
        });
    },
    empty: () => {
      engine.hush(false);
      onStatus("Nothing was heard. Please try again.");
    },
    denied: () => {
      engine.hush(false);
      onStatus("The microphone is blocked. You can type instead.");
    },
    cancelled: () => engine.hush(false),
  });
  const live = rec.state === "recording";
  return (
    <button
      type="button"
      disabled={working || rec.state === "requesting"}
      aria-pressed={live}
      aria-label={live ? "Stop listening" : "Speak"}
      title={live ? "Stop listening" : "Speak"}
      onClick={() => {
        if (live) return rec.stop();
        onStart?.();
        engine.hush(true);
        onStatus("Listening… tap again when you're done.");
        void rec.start();
      }}
      className={cx("press grid size-11 shrink-0 place-items-center rounded-btn border disabled:opacity-40", live ? "animate-pulse motion-reduce:animate-none border-transparent bg-danger text-white" : "border-line-strong bg-surface-2 text-text", className)}
    >
      {live ? <Square size={16} fill="currentColor" aria-hidden /> : <Mic size={18} aria-hidden />}
    </button>
  );
}
