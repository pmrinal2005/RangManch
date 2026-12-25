"use client";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { useRecorder } from "@/lib/hooks/useRecorder";
import { engine, useApp } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { cx } from "../common/Button";
import { MicOrb } from "../home/MicOrb";
import { Waveform } from "../home/Waveform";

export function AnswerDock() {
  const { phase, story, optionOrder, chosen, answer, ask, origin, online } = useApp();
  const [micOff, setMicOff] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const rec = useRecorder({
    audio: (audio) => void engine.answer({ audio }),
    empty: () => {
      setShake((n) => n + 1);
      setNote(S.mic.empty);
    },
    denied: () => setMicOff(true),
  });
  const { reset, state } = rec;
  const judging = phase === "judging";
  useEffect(() => {
    if (phase === "answering" && state === "processing") reset();
  }, [phase, state, reset]);
  if (!story) return null;

  // Showcases never call the server, so nothing can listen to a spoken answer.
  const speak = origin === "live" && !micOff && ask < 2 && online;
  const heard = answer?.heardEnglish;
  const label = judging
    ? S.question.thinking
    : !speak
      ? ask === 2
        ? S.question.unclear
        : S.question.tapOne
      : state === "requesting"
        ? S.mic.asking
        : state === "recording"
          ? S.mic.stop
          : S.question.say;

  return (
    <motion.section
      aria-label={S.question.region}
      initial={{ y: 60, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 80, opacity: 0 }}
      transition={{ type: "spring", stiffness: 320, damping: 28 }}
      className="fixed inset-x-0 bottom-0 z-40 rounded-t-stage border border-line-strong bg-overlay p-4 pb-[calc(16px+env(safe-area-inset-bottom))] md:absolute md:inset-x-auto md:bottom-4 md:left-1/2 md:-ml-[220px] md:w-[440px] md:rounded-stage md:p-5"
    >
      {speak && (
        <Waveform bars={32} height={44} mode={state === "recording" ? "live" : judging ? "collapsed" : "idle"} levels={rec.levels}>
          <MicOrb
            size={80}
            state={phase === "answering" ? state : "processing"}
            secondsLeft={rec.secondsLeft}
            shake={shake}
            label={label}
            onPress={() => {
              setNote(null);
              if (state === "recording") rec.stop();
              else void rec.start();
            }}
          />
        </Waveform>
      )}
      <p role="status" className={cx("text-center text-body font-semibold", speak ? "mb-3 mt-4" : "mb-3")}>
        {heard ? (
          <>
            <span className="font-medium text-text-2">{S.question.youSaid} </span>
            {heard}
            <span className="block text-meta font-medium text-text-2">{S.question.english}</span>
          </>
        ) : (
          (note ?? label)
        )}
      </p>
      <div className="grid grid-cols-2 gap-3">
        {optionOrder.map((id) => {
          const option = story.question.options.find((o) => o.id === id);
          const picked = chosen === id;
          return (
            <motion.button
              key={id}
              type="button"
              lang={story.language}
              disabled={judging || state === "recording" || phase === "question"}
              onClick={() => void engine.answer({ option: id })}
              animate={picked ? { scale: [1, 1.04, 1] } : { scale: 1 }}
              transition={picked ? { repeat: Infinity, duration: 0.8 } : undefined}
              className={cx(
                "min-h-14 rounded-btn border-2 bg-surface-2 px-3 py-2 font-semibold !leading-[1.35] text-text transition-opacity hover:border-text-2",
                ask === 2 ? "min-h-[76px] border-violet text-[18px] shadow-[0_0_24px_-4px_var(--violet)]" : "border-line-strong text-[16px]",
                picked && "border-violet",
                judging && chosen && !picked && "opacity-40",
              )}
            >
              {option?.label}
            </motion.button>
          );
        })}
      </div>
    </motion.section>
  );
}
