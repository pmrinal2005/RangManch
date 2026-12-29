"use client";
import { useEffect, useState } from "react";
import { useRecorder } from "@/lib/hooks/useRecorder";
import { engine, useApp } from "@/lib/state/engine";
import { WORDS } from "@/lib/story/words";
import { LANGUAGE_NAMES } from "@/lib/strings";
import { Button } from "../common/Button";
import { Dialog } from "../common/Dialog";
import { MicButton } from "../home/MicButton";
import { Waveform } from "../home/Waveform";

/** Speak (or type) your own twist, check the words, then send it into the story. */
export function TwistPanel({ onClose }: { onClose: () => void }) {
  const { language, mode, phase } = useApp();
  const [text, setText] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [hearing, setHearing] = useState(false);
  const [sending, setSending] = useState(false);
  const [shake, setShake] = useState(0);
  const lang = language ?? "en";
  const drill = mode === "drill";
  const retry = (why: string) => {
    setShake((n) => n + 1);
    setNote(why);
  };
  const rec = useRecorder({
    audio: (audio) => {
      setHearing(true);
      setNote(null);
      void engine.hearTwist(audio).then((heard) => {
        setHearing(false);
        rec.reset();
        if (heard) setText(heard);
        else retry(heard === null ? "Listening isn't working right now. You can type it instead." : "I didn't catch that. Please try again, or type it.");
      });
    },
    empty: () => retry("I didn't hear anything. Tap the mic and try again."),
    denied: () => setNote("The microphone is off. Type your twist below."),
  });
  const open = rec.state === "recording" || rec.state === "requesting";
  useEffect(() => {
    engine.hush(open);
    return () => engine.hush(false);
  }, [open]);

  const send = async () => {
    const words = text.trim();
    if (words.replace(/[\s\p{P}]/gu, "").length < 3) return retry("That is very short. Say a little more.");
    rec.cancel();
    setSending(true);
    setNote(null);
    const result = await engine.submitTwist({ text: words });
    setSending(false);
    if (result === "ok") onClose();
    else if (result === "unanswered") retry(drill ? "That does not say what you would do, so nothing was marked. Name an action." : "I could not find an idea in that. Say what happens next.");
    else if (result === "unsuitable") retry("Let's keep it friendly for everyone. Try another idea.");
    else retry("That didn't go through. Your words are still here.");
  };

  return (
    <Dialog
      open
      keepOpen
      onOpenChange={(next) => !next && !sending && onClose()}
      title={drill ? "What would you do?" : "Speak your own twist"}
      description={`${WORDS[lang].twist} · ${LANGUAGE_NAMES[lang].english} or a mix is fine`}
      footer={
        <>
          <Button look="quiet" disabled={sending} onClick={onClose}>
            Cancel
          </Button>
          <Button look="primary" disabled={sending || hearing || open || !text.trim() || phase === "judging"} onClick={() => void send()}>
            {sending ? "Writing your twist…" : drill ? "Do this" : "Use this twist"}
          </Button>
        </>
      }
    >
      <div className="grid justify-items-center gap-3">
        <Waveform bars={24} height={40} mode={rec.state === "recording" ? "live" : hearing ? "flat" : "idle"} levels={rec.levels}>
          <MicButton
            state={sending ? "processing" : rec.state}
            secondsLeft={rec.secondsLeft}
            shake={shake}
            label={rec.state === "recording" ? "Stop recording" : text ? "Record again" : "Record your twist"}
            onPress={() => {
              setNote(null);
              if (rec.state === "recording") rec.stop();
              else void rec.start();
            }}
          />
        </Waveform>
        <p role="status" className="min-h-6 text-center text-body font-semibold">
          {note ?? (rec.state === "recording" ? "Listening… tap to stop" : hearing ? "Writing down what you said…" : text ? "Is this right? Edit it, or tap the mic to record again." : "Tap the mic, or type below.")}
        </p>
        <textarea
          aria-label="Your twist"
          lang={lang}
          dir="auto"
          rows={3}
          maxLength={240}
          value={text}
          disabled={sending}
          onChange={(e) => setText(e.target.value)}
          placeholder="A friendly elephant offers them a ride…"
          className="w-full resize-none rounded-btn border border-line-strong bg-surface-2 px-3.5 py-2.5 text-body !leading-[1.7] outline-none placeholder:text-text-3 focus:border-focus"
        />
      </div>
    </Dialog>
  );
}
