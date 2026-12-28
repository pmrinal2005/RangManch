"use client";
import { LoaderCircle, Mic, RotateCcw, Square, Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { engine } from "@/lib/state/engine";
import { MAX_SECONDS, MIN_SECONDS, prepareClip, type CheckedClip } from "@/lib/voices/clip";
import { Button, cx } from "../common/Button";

/** 10–15 seconds from the microphone or a file, with a timer, a level meter and a listen-back. */
export function VoiceRecorder({ onClip, onRecording, disabled }: { onClip: (clip: CheckedClip | null) => void; onRecording: (on: boolean) => void; disabled?: boolean }) {
  const [state, setState] = useState<"idle" | "asking" | "recording" | "checking">("idle");
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [clip, setClip] = useState<CheckedClip | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const live = useRef<{ stop: () => void } | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      live.current?.stop();
    };
  }, []);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  const reset = useCallback(() => {
    setClip(null);
    setUrl(null);
    setNote("");
    setSeconds(0);
    onClip(null);
  }, [onClip]);

  const check = async (source: Blob) => {
    setState("checking");
    try {
      const made = await prepareClip(source);
      if (!alive.current) return;
      setClip(made);
      setUrl(URL.createObjectURL(made.blob));
      setNote(made.problem ?? (made.trimmed ? `Only the first ${MAX_SECONDS} seconds will be used.` : ""));
      onClip(made.problem ? null : made);
    } catch {
      if (alive.current) setNote("That file could not be read. Try a WAV or MP3 recording.");
    }
    if (alive.current) setState("idle");
  };

  const start = async () => {
    reset();
    setState("asking");
    let stream: MediaStream;
    try {
      if (typeof MediaRecorder === "undefined") throw new Error("no recorder");
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      if (!alive.current) return;
      setState("idle");
      return setNote("The microphone is not available. Allow it in your browser, or upload a short voice clip instead.");
    }
    if (!alive.current) return stream.getTracks().forEach((t) => t.stop());
    engine.hush(true);
    onRecording(true);
    const audio = new AudioContext();
    const analyser = audio.createAnalyser();
    analyser.fftSize = 1024;
    audio.createMediaStreamSource(stream).connect(analyser);
    void audio.resume().catch(() => undefined);
    const samples = new Float32Array(analyser.fftSize);
    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    const began = performance.now();
    const tick = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      setLevel(Math.min(1, Math.sqrt(samples.reduce((a, v) => a + v * v, 0) / samples.length) * 6));
      const t = (performance.now() - began) / 1000;
      setSeconds(Math.min(MAX_SECONDS, t));
      if (t >= MAX_SECONDS) stop();
    }, 80);
    const stop = () => {
      clearInterval(tick);
      if (recorder.state !== "inactive") recorder.stop();
    };
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.onstop = () => {
      live.current = null;
      stream.getTracks().forEach((t) => t.stop());
      void audio.close().catch(() => undefined);
      engine.hush(false);
      if (!alive.current) return;
      onRecording(false);
      setLevel(0);
      void check(new Blob(chunks, { type: recorder.mimeType }));
    };
    live.current = { stop };
    recorder.start();
    setState("recording");
  };

  return (
    <div className="grid gap-2.5">
      {state === "recording" && (
        <div className="grid gap-2 rounded-card border-2 border-focus p-3">
          <div className="flex items-baseline justify-between">
            <span className="text-[24px] font-extrabold tabular-nums" role="timer">
              0:{String(Math.floor(seconds)).padStart(2, "0")}
            </span>
            <span className="text-meta text-text-2">{seconds < MIN_SECONDS ? "Keep going…" : seconds < 10 ? "Nearly there" : "Lovely. Stop when you are ready."}</span>
          </div>
          <div aria-hidden className="h-3 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full rounded-full bg-focus transition-[width] duration-75" style={{ width: `${Math.max(3, level * 100)}%` }} />
          </div>
          <Button look="primary" icon={<Square size={16} fill="currentColor" aria-hidden />} onClick={() => live.current?.stop()}>
            Stop recording
          </Button>
        </div>
      )}
      {state !== "recording" && (
        <div className="flex flex-wrap gap-2">
          <Button look={clip ? "secondary" : "primary"} disabled={disabled || state !== "idle"} onClick={() => void start()} icon={clip ? <RotateCcw size={18} aria-hidden /> : <Mic size={18} aria-hidden />}>
            {state === "asking" ? "Waiting for the microphone…" : clip ? "Re-record" : "Record 10–15 seconds"}
          </Button>
          <label className={cx("press inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-btn border border-line bg-surface-2 px-4 text-body font-semibold has-focus-visible:outline-2 has-focus-visible:outline-focus", (disabled || state !== "idle") && "pointer-events-none opacity-50")}>
            <Upload size={18} aria-hidden />
            Upload a clip
            <input
              type="file"
              accept="audio/*"
              className="sr-only"
              disabled={disabled || state !== "idle"}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                reset();
                if (file.size > 10 * 1024 * 1024) return setNote("Please choose a clip under 10 MB.");
                void check(file);
              }}
            />
          </label>
        </div>
      )}
      {state === "checking" && (
        <p role="status" className="flex items-center gap-2 text-meta">
          <LoaderCircle size={16} className="animate-spin motion-reduce:animate-none" aria-hidden /> Listening to your clip…
        </p>
      )}
      {url && <audio controls src={url} aria-label="Listen to your recording" className="w-full" />}
      {note && (
        <p role="alert" className="text-meta font-semibold">
          {note}
        </p>
      )}
      {clip && !clip.problem && <p className="text-meta text-ok">Sounds clear ({Math.round(clip.seconds)} s). Listen back before you go on.</p>}
    </div>
  );
}
