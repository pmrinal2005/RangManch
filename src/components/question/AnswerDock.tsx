"use client";
import { motion } from "motion/react";
import { Pencil, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { PLAYER_COLORS, turnOf } from "@/lib/state/journey";
import { useRecorder } from "@/lib/hooks/useRecorder";
import { engine, useApp } from "@/lib/state/engine";
import { LANGUAGE_NAMES, S } from "@/lib/strings";
import { Button, cx } from "../common/Button";
import { DrawTwist } from "./DrawTwist";
import { TwistPanel } from "./TwistPanel";
import { MicButton } from "../home/MicButton";
import { Waveform } from "../home/Waveform";

/**
 * Speak or tap. Both buttons are always here, always look the same, and sit in
 * an order that was shuffled once for this story.
 */
export function AnswerDock({ docked }: { docked?: boolean }) {
  const { phase, story, choiceOrder, chosen, answer, ask, origin, online, voiceOff, misses, judgeError, translating } = useApp();
  const [micOff, setMicOff] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const rec = useRecorder({
    audio: (audio) => void engine.answer({ audio }),
    empty: () => {
      setShake((n) => n + 1);
      setNote(S.composer.empty);
    },
    denied: () => setMicOff(true),
  });
  const { reset, state, cancel } = rec;
  const judging = phase === "judging";
  const [panel, setPanel] = useState<"twist" | "draw" | null>(null);
  const { mode, doodled, coop, chapter, totalChapters } = useApp();
  // Ambient sound stays out of the microphone.
  useEffect(() => {
    engine.hush(state === "recording" || state === "requesting");
    return () => engine.hush(false);
  }, [state]);
  useEffect(() => {
    if (phase === "answering" && state === "processing") reset();
  }, [phase, state, reset]);
  if (!story) return null;

  // Finished stories never call the server, so nothing can listen to a spoken answer there.
  const speak = origin === "live" && !micOff && !voiceOff && ask < 2 && online;
  const heard = answer?.heardEnglish;
  // Three different things, said differently: not an answer, nothing heard, and the check itself failing.
  const feedback = judging
    ? null
    : judgeError
      ? S.question.checkFailed
      : misses.length && ask < 2
        ? misses[misses.length - 1]
          ? S.question.notAnswer
          : S.question.unheard
        : null;
  const label = judging
    ? S.question.thinking
    : !speak
      ? ask === 2
        ? S.question.unclear
        : S.question.tapOne
      : state === "requesting"
        ? S.composer.asking
        : state === "recording"
          ? S.composer.stop
          : S.question.say;
  const labels = { safe: story.question.safeLabel, unsafe: story.question.unsafeLabel };
  const twistable = engine.canTwist;
  const turn = coop ? turnOf(chapter, totalChapters) : 0;

  return (
    <motion.section
      aria-label={S.question.region}
      initial={{ y: 60, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 80, opacity: 0 }}
      transition={{ type: "spring", stiffness: 320, damping: 28 }}
      className={cx(
        "answer-dock z-40 rounded-t-stage border border-line-strong bg-overlay p-4 text-text shadow-float max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:pb-[calc(16px+env(safe-area-inset-bottom))] md:rounded-[20px]",
        docked ? "md:mt-3" : "md:absolute md:inset-x-2 md:bottom-2",
      )}
    >
      {coop && (
        <p className="dock-coop mb-2 text-center text-meta font-extrabold" style={{ color: PLAYER_COLORS[turn] }}>
          {coop.players[turn].name}&apos;s turn · {LANGUAGE_NAMES[coop.players[turn].lang].english}
        </p>
      )}
      {speak && (
        <div className="dock-wave">
        <Waveform bars={24} height={40} mode={state === "recording" ? "live" : judging ? "flat" : "idle"} levels={rec.levels}>
          <MicButton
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
        </div>
      )}
      <div role="status" className={cx("dock-status text-center text-body font-semibold", speak ? "mb-3 mt-3.5" : "mb-3")}>
        {heard ? (
          <>
            <span className="text-text-2">{S.question.youSaid}</span> {heard}
          </>
        ) : (
          (note ?? feedback ?? label)
        )}
        {heard && feedback && <span className="mt-1 block text-meta text-text-2">{feedback}</span>}
        {judging && (
          <span aria-hidden className="ml-2 inline-flex gap-1 align-middle">
            {[0, 1, 2].map((i) => (
              <span key={i} className="think-dot size-1.5 rounded-full bg-accent" style={{ animationDelay: `${i * 0.16}s` }} />
            ))}
          </span>
        )}
      </div>
      <div className="dock-choices grid grid-cols-2 gap-2.5">
        {choiceOrder.map((id) => {
          const picked = chosen === id;
          return (
            <motion.button
              key={id}
              type="button"
              lang={story.language}
              disabled={judging || Boolean(translating)}
              onClick={() => {
                cancel();
                void engine.answer({ choice: id });
              }}
              whileTap={{ scale: 0.97 }}
              className={cx(
                "min-h-14 rounded-btn border-2 bg-surface-2 px-3 py-2 font-bold !leading-[1.35] text-text transition-[opacity,border-color] duration-150 hover:border-text-2",
                ask === 2 ? "min-h-[76px] text-[18px]" : "text-body",
                picked ? "border-focus" : ask === 2 ? "border-text-2" : "border-line-strong",
                judging && chosen && !picked && "opacity-45",
              )}
            >
              {labels[id]}
            </motion.button>
          );
        })}
      </div>
      <div className={cx("dock-extra mt-2.5 grid gap-2.5", mode === "open" && "grid-cols-2")}>
        <Button
          className="!min-h-11 !px-2"
          icon={<Sparkles size={16} aria-hidden />}
          disabled={judging || !twistable}
          title={twistable ? undefined : "Your own twist needs a live story made with a Sarvam key"}
          onClick={() => {
            cancel();
            setPanel("twist");
          }}
        >
          {mode === "drill" ? "Say what you'd do" : "Speak your own twist"}
        </Button>
        {mode === "open" && (
          <Button
            className="!min-h-11 !px-2"
            icon={<Pencil size={16} aria-hidden />}
            disabled={judging}
            onClick={() => {
              cancel();
              setPanel("draw");
            }}
          >
            Draw a twist
          </Button>
        )}
      </div>
      {!twistable && <p className="dock-note mt-1.5 text-center text-tiny text-text-2">Spoken twists need a live story with a Sarvam key.</p>}
      {doodled && (
        <p role="status" className="mt-1.5 text-center text-meta font-semibold">
          Your {doodled} is ready. Now choose what happens.
        </p>
      )}
      {panel === "twist" && <TwistPanel onClose={() => setPanel(null)} />}
      {panel === "draw" && <DrawTwist onClose={() => setPanel(null)} />}
    </motion.section>
  );
}
