"use client";
import { Clapperboard, Languages, Play, RotateCcw, TriangleAlert, VolumeX } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { isWide, ratioOf } from "@/lib/format";
import { useStill } from "@/lib/hooks/useMedia";
import { engine, useApp } from "@/lib/state/engine";
import { isAsking, isLoading } from "@/lib/state/machine";
import { S } from "@/lib/strings";
import { Button, cx } from "../common/Button";
import { LayerRoot } from "../common/Tooltip";
import { HandOff } from "../coop/CoOp";
import { AnswerDock } from "../question/AnswerDock";
import { EndingCard } from "../question/EndingCard";
import { QuestionBubble } from "../question/QuestionBubble";
import { CanvasPlayer } from "./CanvasPlayer";
import { ControlBar } from "./ControlBar";
import { STUDIO } from "@/lib/routes";

const EASE = [0.2, 0.8, 0.2, 1] as const;

/** Two panels that part once. The voices have already started behind them. */
function CurtainReveal() {
  const { curtain } = useApp();
  const still = useStill();
  const [opened, setOpened] = useState(0);
  if (!curtain || still || opened === curtain) return null;
  return (
    <div key={curtain} aria-hidden className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      {(["-104%", "104%"] as const).map((x) => (
        <motion.span
          key={x}
          initial={{ x: 0 }}
          animate={{ x }}
          transition={{ duration: 0.6, ease: EASE }}
          onAnimationComplete={() => setOpened(curtain)}
          className="absolute inset-y-0 w-[52%]"
          style={{ [x[0] === "-" ? "left" : "right"]: 0, background: "repeating-linear-gradient(90deg,#8f2f3f 0 18px,#7a2837 18px 26px,#a33a4b 26px 34px)" }}
        />
      ))}
    </div>
  );
}

function useStatusLine(): string | null {
  const { phase, story, assetOrder, assetStatus, holding, translating, soundMissing, muted, origin, writing, chapter, totalChapters } = useApp();
  const [turn, setTurn] = useState(0);
  const waiting = isLoading(phase);
  useEffect(() => {
    if (!waiting) return;
    const id = setInterval(() => setTurn((n) => n + 1), 1700);
    return () => clearInterval(id);
  }, [waiting]);
  if (writing) return chapter < totalChapters - 1 ? S.chapter.writing(chapter + 2) : S.chapter.finale;
  if (translating) return S.status.translating;
  if (holding) return S.status.next;
  if (phase === "briefing") return S.status.understanding;
  if (phase === "showcase" || (phase === "drawing" && origin !== "live")) return S.status.voices;
  if (phase === "spine") return turn % 2 ? S.status.stage : S.status.pencils;
  if (phase === "drawing" && story) {
    const drawing = assetOrder.filter((id) => assetStatus[id] === "drawing" || assetStatus[id] === "repairing");
    const lines = [S.status.pencils, ...drawing.map((id) => S.status.drawing(story.entities.find((m) => m.assetId === id)?.nameLocal ?? "")), S.status.voices];
    return lines[turn % lines.length];
  }
  if (soundMissing && !muted && ["playing", "question", "ending"].includes(phase)) return S.status.noSound;
  return null;
}

function StatusLine() {
  const text = useStatusLine();
  const { translating, soundMissing, phase, origin, story } = useApp();
  const loading = isLoading(phase);
  const Icon = translating ? Languages : soundMissing && !loading ? VolumeX : null;
  return (
    <div className={cx("pointer-events-none absolute inset-x-3 z-20 flex flex-col items-center gap-1", loading ? "bottom-3" : "top-3")}>
      <div role="status">
        <AnimatePresence mode="wait">
          {text && (
            <motion.span
              key={text}
              lang={phase === "drawing" ? story?.language : undefined}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              className="inline-flex min-h-9 items-center gap-2 rounded-full bg-black/75 px-4 py-1.5 text-center text-meta font-semibold text-white"
            >
              {Icon && <Icon size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />}
              {text}
            </motion.span>
          )}
        </AnimatePresence>
      </div>
      {loading && origin === "live" && (
        <button type="button" onClick={() => engine.cancelStory()} className="press pointer-events-auto min-h-11 rounded-btn px-4 text-body font-semibold text-white underline underline-offset-4">
          {S.cancel}
        </button>
      )}
    </div>
  );
}

function ErrorPanel() {
  return (
    <div role="alert" className="absolute inset-0 z-30 grid place-items-center overflow-y-auto bg-black/60 p-4 [align-items:safe_center]">
      <div className="w-full rounded-card border border-line-strong bg-overlay p-5 text-center">
        <TriangleAlert size={26} strokeWidth={1.75} aria-hidden className="mx-auto text-danger" />
        <h2 className="mb-4 mt-2 text-[20px] font-bold leading-7">{S.error.stage}</h2>
        <div className="grid gap-2">
          {engine.canRetry && (
            <Button look="primary" icon={<RotateCcw size={18} strokeWidth={2} aria-hidden />} onClick={() => engine.retry()}>
              {S.error.retry}
            </Button>
          )}
          <Button icon={<Clapperboard size={18} strokeWidth={1.75} aria-hidden />} onClick={() => engine.go(`${STUDIO}#showcases`)}>
            {S.error.watch}
          </Button>
          <Button look="quiet" onClick={() => engine.go(STUDIO)}>
            {S.error.home}
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Native full screen where it exists; a fixed layer on iPhones, where it does not. */
function useFullscreen(node: HTMLElement | null) {
  const [full, setFull] = useState(false);
  useEffect(() => {
    const sync = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", sync);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, []);
  const toggle = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else if (node?.requestFullscreen) node.requestFullscreen().catch(() => setFull((f) => !f));
    else setFull((f) => !f);
  }, [node]);
  return [full, toggle] as const;
}

/** The stage: picture, curtain, controls, question and ending. The story page and the drill share it. */
export function Stage({ onSource, onFresh, fit = false }: { onSource?: () => void; onFresh?: () => void; /** Size from the space around it (the one-screen drill). */ fit?: boolean }) {
  const { phase, story, said, needsTap, error, brief, launch, paused, aspect } = useApp();
  // Square and wide pictures are short: the cards go underneath instead of over them.
  // In the one-screen drill they never cover the picture, whatever its shape.
  const docked = fit || isWide(aspect);
  const cards = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!fit && docked && (phase === "answering" || phase === "done")) cards.current?.scrollIntoView({ block: "nearest", behavior: engine.reduced ? "auto" : "smooth" });
  }, [fit, docked, phase]);
  const [layer, setLayer] = useState<HTMLElement | null>(null);
  // Co-op: answering waits until the next player says they have the mic.
  const { coop, chapter, curtain } = useApp();
  const [handed, setHanded] = useState("");
  const turnKey = `${story?.id}:${chapter}:${curtain}`;
  const handOff = Boolean(coop) && isAsking(phase) && phase !== "judging" && handed !== turnKey && !error;
  const [full, toggleFull] = useFullscreen(layer);
  const [awake, setAwake] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Controls step back after three seconds and return on any move, tap or focus.
  const wake = useCallback(() => {
    setAwake(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAwake(false), 3000);
  }, []);
  useEffect(() => {
    timer.current = setTimeout(() => setAwake(false), 3000);
    return () => clearTimeout(timer.current);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || el.closest?.("input, textarea, select, [role=dialog], [contenteditable]")) return;
      const key = e.key.toLowerCase();
      if (key === " ") {
        if (el.closest?.("button, a")) return; // Space already presses the focused control
        e.preventDefault();
        if (engine.canPause) engine.togglePlay();
      } else if (key === "r") engine.replayScene();
      else if (key === "m") engine.toggleMute();
      else if (key === "c") engine.toggleCaptions();
      else if (key === "f") toggleFull();
      else if (key === "escape" && full) toggleFull();
      else return;
      wake();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleFull, full, wake]);

  const glow = story?.palette.primary ?? "#FF8A3D";
  const controls = ["playing", "question", "ending"].includes(phase) && !error && !needsTap;
  return (
    <LayerRoot.Provider value={full ? layer : null}>
      <div
        ref={setLayer}
        data-full={full}
        data-shape={ratioOf(aspect) >= 1.5 ? "wide" : ratioOf(aspect) >= 1 ? "square" : "tall"}
        data-cards={!error && !handOff && (phase === "answering" || phase === "judging" || phase === "done")}
        className={cx("stage-layer grid w-full place-items-center", full && "fixed inset-0 z-40 bg-bg", full && docked && "content-center overflow-y-auto")}
      >
        <div className="stage-slot contents">
        <div className="stage-box relative isolate z-10" data-full={full} data-cards={docked && (phase === "answering" || phase === "judging" || phase === "done")} style={{ "--ar": ratioOf(aspect) } as CSSProperties}>
          <div aria-hidden className="stage-glow pointer-events-none absolute -inset-x-1/3 -inset-y-10 -z-10" style={{ background: `radial-gradient(closest-side, ${glow}, transparent)` }} />
          <motion.div layoutId={launch ?? undefined} transition={{ duration: 0.6, ease: EASE }} aria-hidden className="absolute inset-0 bg-[#1a141f] shadow-float" style={{ borderRadius: 24 }} />
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4, delay: 0.12 }}
            onPointerMove={wake}
            onPointerDown={wake}
            onFocus={wake}
            className="absolute inset-0 overflow-hidden rounded-stage border border-line-strong bg-[#1a141f]"
          >
            <CanvasPlayer />
            <CurtainReveal />
            {isAsking(phase) && !error && <QuestionBubble />}
            {!error && phase !== "done" && !needsTap && <StatusLine />}
            {handOff && <HandOff onReady={() => setHanded(turnKey)} />}
            {controls && <ControlBar shown={awake || paused} full={full} onFull={toggleFull} onSource={onSource} />}
            {needsTap && !error && (
              <button type="button" onClick={() => engine.tapToPlay()} className="absolute inset-0 z-30 grid place-items-center bg-black/60 text-white">
                <span className="grid justify-items-center gap-4 text-[22px] font-bold">
                  <span className="grid size-24 place-items-center rounded-full bg-[#ff8a3d] text-[#1b0f06]">
                    <Play size={40} strokeWidth={1.75} fill="currentColor" className="translate-x-1" aria-hidden />
                  </span>
                  {S.status.tapToPlay}
                </span>
              </button>
            )}
            {error && <ErrorPanel />}
          </motion.div>
          {!docked && <AnimatePresence>{(phase === "answering" || phase === "judging") && !error && !handOff && <AnswerDock key="dock" />}</AnimatePresence>}
          {!docked && phase === "done" && !error && <EndingCard onFresh={onFresh} />}
          <p aria-live="polite" lang={story?.language} className="sr-only">
            {said ? `${said.who ? `${said.who}: ` : ""}${said.text}` : (brief?.title ?? "")}
          </p>
        </div>
        </div>
        {docked && (
          <div ref={cards} className="stage-cards relative z-20 w-full max-w-[560px]">
            <AnimatePresence>{(phase === "answering" || phase === "judging") && !error && !handOff && <AnswerDock key="dock" docked />}</AnimatePresence>
            {phase === "done" && !error && <EndingCard onFresh={onFresh} docked />}
          </div>
        )}
      </div>
    </LayerRoot.Provider>
  );
}
