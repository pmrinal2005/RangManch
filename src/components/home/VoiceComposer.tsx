"use client";
import { Keyboard, Mic, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState, type FormEvent } from "react";
import { useRecorder } from "@/lib/hooks/useRecorder";
import { engine, useApp } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { Button } from "../common/Button";
import { MicOrb } from "./MicOrb";
import { Waveform } from "./Waveform";

export function VoiceComposer() {
  const { phase, composerNote, exhausted, online } = useApp();
  const [hint, setHint] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [shake, setShake] = useState(0);
  const rec = useRecorder({
    // A beat for the bars to fold into the light, then the orb leaves for the stage.
    audio: (audio) => setTimeout(() => void engine.submitIdea({ audio, hint: hint ?? undefined }), 260),
    empty: () => {
      setShake((n) => n + 1);
      engine.cancelInput(S.mic.empty);
    },
    denied: () => engine.micOff(),
    cancelled: () => engine.cancelInput(),
  });
  const blocked = exhausted || !online;
  const typing = phase === "typing";

  const press = () => {
    if (rec.state === "recording") rec.stop();
    else if (rec.state === "idle" && engine.beginRecording()) void rec.start();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim() && !blocked) void engine.submitIdea({ text: text.trim() });
  };

  const label =
    rec.state === "requesting" ? S.mic.asking : rec.state === "recording" ? S.mic.stop : rec.state === "processing" ? S.mic.understanding : S.mic.tap;
  const note = !online ? S.mic.offline : exhausted ? S.quota.usedUp : composerNote;

  return (
    <section aria-label={S.mic.tap} className="glass mx-auto w-full max-w-[760px] rounded-stage px-5 py-6 md:px-8 md:py-7">
      <AnimatePresence mode="wait" initial={false}>
        {typing ? (
          <motion.form key="type" onSubmit={submit} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.26 }} className="grid gap-3">
            <label htmlFor="idea" className="flex items-center gap-2 text-body font-semibold">
              <Keyboard size={20} strokeWidth={1.75} aria-hidden />
              {composerNote ?? S.mic.typeLabel}
            </label>
            <textarea
              id="idea"
              autoFocus
              rows={3}
              maxLength={300}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) submit(e);
              }}
              placeholder={S.mic.typePlaceholder}
              className="w-full resize-none rounded-btn border border-line-strong bg-surface-2 px-4 py-3 text-[18px] leading-7 text-text placeholder:text-text-3"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button look="quiet" icon={<Mic size={20} strokeWidth={1.75} aria-hidden />} disabled={blocked} onClick={press}>
                {S.mic.tryMic}
              </Button>
              <Button type="submit" look="primary" disabled={blocked || !text.trim()} className="min-h-12 min-w-32">
                {S.mic.create}
              </Button>
            </div>
          </motion.form>
        ) : (
          <motion.div key="speak" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="grid justify-items-center">
            {hint && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mb-6 flex max-w-full items-start gap-2 rounded-card border border-line-strong bg-surface-2 py-3 pl-5 pr-2">
                <p>
                  <span className="block text-meta text-text-2">{S.mic.readAloud}</span>
                  <span className="block text-[20px] font-semibold leading-7">{hint}</span>
                </p>
                <button type="button" onClick={() => setHint(null)} aria-label={S.mic.unpin} className="grid size-11 shrink-0 place-items-center rounded-btn text-text-2 hover:text-text">
                  <X size={18} strokeWidth={1.75} aria-hidden />
                </button>
              </motion.div>
            )}
            <Waveform mode={rec.state === "recording" ? "live" : rec.state === "processing" ? "collapsed" : "idle"} levels={rec.levels}>
              <MicOrb id="mic-orb" layoutId="orb" state={rec.state} secondsLeft={rec.secondsLeft} disabled={blocked} shake={shake} label={label} onPress={press} />
            </Waveform>
            <p className="mt-5 text-[18px] font-semibold leading-6" aria-live="polite">
              {label}
            </p>
            <p className={`mt-1 min-h-[22px] text-center text-body ${note ? "text-warn" : "text-text-2"}`} role="status">
              {note ?? (rec.state === "recording" ? S.mic.listening : "")}
            </p>
            <Button look="quiet" disabled={blocked || rec.state !== "idle"} icon={<Keyboard size={18} strokeWidth={1.75} aria-hidden />} onClick={() => engine.startTyping()}>
              {S.mic.typeInstead}
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
      {!typing && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 border-t border-line pt-5">
          <span className="w-full text-center text-meta text-text-2">{S.mic.trySaying}</span>
          {S.hints.map((h) => (
            <button
              key={h}
              type="button"
              aria-pressed={hint === h}
              disabled={blocked || rec.state !== "idle"}
              onClick={() => setHint(h)}
              className={`press min-h-11 rounded-chip border bg-surface-2 px-3.5 text-[14px] leading-5 disabled:opacity-50 ${hint === h ? "border-violet text-text" : "border-line text-text-2"}`}
            >
              {h}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
