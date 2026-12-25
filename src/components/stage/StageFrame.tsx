"use client";
import { Clapperboard, Languages, Mic, Play, RotateCcw, TriangleAlert, VolumeX } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { useStill } from "@/lib/hooks/useMedia";
import { engine, useApp } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { Button } from "../common/Button";
import { EndingCard } from "../question/EndingCard";
import { QuestionBubble } from "../question/QuestionBubble";
import { CanvasPlayer } from "./CanvasPlayer";

const EASE = [0.2, 0.8, 0.2, 1] as const;

/** Two soft panels that part once. Audio has already started behind them. */
function CurtainReveal() {
  const { curtain } = useApp();
  const still = useStill();
  const [skipped, setSkipped] = useState(0);
  if (!curtain || still || skipped === curtain) return null;
  return (
    <div key={curtain} aria-hidden className="absolute inset-0 z-20 overflow-hidden" onPointerDown={() => setSkipped(curtain)}>
      {(["-104%", "104%"] as const).map((x) => (
        <motion.span
          key={x}
          initial={{ x: 0 }}
          animate={{ x }}
          transition={{ duration: 0.6, ease: EASE }}
          onAnimationComplete={() => setSkipped(curtain)}
          className="absolute inset-y-0 w-[52%]"
          style={{
            [x === "104%" ? "right" : "left"]: 0,
            background: "repeating-linear-gradient(90deg, #7d2636 0 14px, #953448 14px 30px, #a33a4b 30px 40px)",
            boxShadow: "0 0 40px 10px rgba(20,6,12,0.55)",
          }}
        />
      ))}
    </div>
  );
}

/** Short lines that say what is really happening while the story is made. */
function useStatusLine(): string | null {
  const { phase, holding, translating, soundMissing, story, assetOrder, assetStatus, origin } = useApp();
  const [turn, setTurn] = useState(0);
  const waiting = ["briefing", "spine", "drawing", "showcase"].includes(phase);
  useEffect(() => {
    if (!waiting) return;
    const id = setInterval(() => setTurn((n) => n + 1), 1600);
    return () => clearInterval(id);
  }, [waiting]);
  if (translating) return S.status.translating;
  if (holding) return S.status.next;
  if (phase === "briefing") return S.mic.understanding;
  if (phase === "spine") return turn % 2 ? S.status.pencils : S.status.stage;
  if (phase === "showcase" || (phase === "drawing" && origin === "showcase")) return S.status.voices;
  if (phase === "drawing" && story) {
    const drawing = assetOrder.filter((id) => ["drawing", "repairing"].includes(assetStatus[id]));
    const lines = [...drawing.map((id) => S.status.drawing(story.cast.find((m) => m.assetId === id)?.name ?? "")), S.status.voices];
    return lines[turn % lines.length];
  }
  if (soundMissing && ["playing", "question", "ending"].includes(phase)) return S.status.noSound;
  return null;
}

function StatusPill() {
  const text = useStatusLine();
  const { translating, soundMissing, phase } = useApp();
  const Icon = translating ? Languages : soundMissing && phase !== "drawing" ? VolumeX : null;
  return (
    <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex justify-center" role="status">
      <AnimatePresence mode="wait">
        {text && (
          <motion.span key={text} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.14 }} className="inline-flex min-h-9 items-center gap-2 rounded-full bg-[#0c0a0f]/85 px-4 py-1.5 text-center text-[14px] font-medium leading-5 text-[#f7f3ee]">
            {Icon && <Icon size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />}
            {text}
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  );
}

function ErrorPanel() {
  return (
    <div role="alert" className="absolute inset-0 z-30 grid place-items-center bg-[#0c0a0f]/45 p-5">
      <div className="w-full rounded-card border border-line-strong bg-overlay p-5 text-center">
        <TriangleAlert size={28} strokeWidth={1.75} aria-hidden className="mx-auto text-warn" />
        <h2 className="mb-4 mt-2 text-h2 font-semibold">{S.error.stage}</h2>
        <div className="grid gap-2">
          {engine.canRetry && (
            <Button look="primary" icon={<RotateCcw size={18} strokeWidth={2} aria-hidden />} onClick={() => engine.retry()}>
              {S.error.retry}
            </Button>
          )}
          <Button icon={<Clapperboard size={18} strokeWidth={1.75} aria-hidden />} onClick={() => engine.go("showcases")}>
            {S.error.watch}
          </Button>
          <Button look="quiet" onClick={() => engine.go("home")}>
            {S.error.home}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function StageFrame({ container }: { container: HTMLElement | null }) {
  const { phase, story, said, needsTap, error, origin, brief } = useApp();
  const lamp = ["briefing", "spine"].includes(phase) && !error;
  const asking = ["question", "answering", "judging"].includes(phase);
  return (
    <>
      <div aria-hidden className="absolute -inset-x-24 -inset-y-14 -z-10 opacity-40" style={{ background: `radial-gradient(closest-side, ${story?.palette.primary ?? "#ff8a3d"}, ${story?.palette.primary ?? "#ff8a3d"}66 62%, transparent)` }} />
      <motion.div
        layoutId={origin === "showcase" && story ? `poster-${story.id}` : undefined}
        transition={{ duration: 0.6, ease: EASE }}
        className="relative size-full overflow-hidden border border-line-strong bg-[#1a141f] shadow-stage"
        style={{ borderRadius: 28, containerType: "inline-size" }}
      >
        <CanvasPlayer />
        <CurtainReveal />
        <AnimatePresence>
          {lamp && (
            <motion.div key="lamp" exit={{ opacity: 0, scale: 0.6 }} transition={{ duration: 0.26 }} className="absolute left-1/2 top-[58%] -ml-8">
              <motion.div layoutId="orb" transition={{ type: "spring", stiffness: 220, damping: 28 }} className="relative grid size-16 place-items-center rounded-full bg-[#ff8a3d] text-[#1b0f06]" style={{ borderRadius: 64 }}>
                <span aria-hidden className="halo absolute inset-0 rounded-full bg-[#ff8a3d]" />
                <Mic size={26} strokeWidth={1.75} aria-hidden className="relative" />
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
        {asking && <QuestionBubble />}
        {!error && phase !== "done" && <StatusPill />}
        {needsTap && !error && (
          <button type="button" onClick={() => engine.tapToPlay()} className="absolute inset-0 z-30 grid place-items-center bg-[#0c0a0f]/60 text-[#f7f3ee]">
            <span className="grid justify-items-center gap-4 text-[22px] font-semibold">
              <span className="grid size-24 place-items-center rounded-full bg-[#ff8a3d] text-[#1b0f06]">
                <Play size={40} strokeWidth={1.75} fill="currentColor" className="translate-x-1" aria-hidden />
              </span>
              {S.status.tapToPlay}
            </span>
          </button>
        )}
        {error && <ErrorPanel />}
      </motion.div>
      {phase === "done" && !error && <EndingCard container={container} />}
      <p aria-live="polite" lang={story?.language} className="sr-only">
        {said ? `${said.who ? `${said.who}: ` : ""}${said.text}` : (brief?.title ?? "")}
      </p>
    </>
  );
}

