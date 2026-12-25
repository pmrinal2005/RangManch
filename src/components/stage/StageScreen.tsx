"use client";
import { Info } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { usePhone } from "@/lib/hooks/useMedia";
import { engine, useApp } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { cx } from "../common/Button";
import { SourceDrawer } from "../drill/SourceDrawer";
import { AnswerDock } from "../question/AnswerDock";
import { SceneTimeline } from "./SceneTimeline";
import { StageFrame } from "./StageFrame";
import { LeftTools, RightTools } from "./ToolStack";

/** Native fullscreen where it exists; a fixed layer on iPhones, where it does not. */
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

export function StageScreen() {
  const { phase, mode, brief, language, paused, scenes, slotScene, slot, source, origin } = useApp();
  const [area, setArea] = useState<HTMLElement | null>(null);
  const [full, toggleFull] = useFullscreen(area);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [quiet, setQuiet] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const phone = usePhone();
  const drill = mode === "drill";
  const rolling = ["playing", "ending"].includes(phase) && !paused;
  const asking = ["question", "answering", "judging"].includes(phase);

  // Tools step back after three seconds of playback and return on any touch.
  useEffect(() => {
    const wake = () => {
      setQuiet(false);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setQuiet(true), 3000);
    };
    timer.current = setTimeout(() => setQuiet(true), 3000);
    const events = ["pointermove", "pointerdown", "keydown"] as const;
    events.forEach((e) => window.addEventListener(e, wake, { passive: true }));
    return () => {
      clearTimeout(timer.current);
      events.forEach((e) => window.removeEventListener(e, wake));
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || el.closest("input, textarea, [role=dialog]")) return;
      const key = e.key.toLowerCase();
      if (key === " ") {
        if (el.closest("button")) return; // Space already presses the focused button
        e.preventDefault();
        if (engine.canReplay) engine.togglePlay();
      } else if (key === "r") engine.replayScene();
      else if (key === "m") engine.toggleMute();
      else if (key === "f") toggleFull();
      else if (key === "escape" && full) toggleFull();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleFull, full]);

  const openSource = () => {
    if (!engine.get().paused && engine.canReplay && phase !== "done") engine.togglePlay();
    setSourceOpen(true);
  };
  const closeSource = (open: boolean) => {
    setSourceOpen(open);
    if (!open && engine.get().paused) engine.togglePlay();
  };
  const sceneId = slotScene[slot];
  const rule = drill && sceneId ? source?.rules.find((r) => r.id === scenes[sceneId]?.sourcePath) : undefined;
  const ruleIndex = rule && source ? source.rules.indexOf(rule) + 1 : 0;
  const taken = drill ? 352 : 262;
  const style = { "--stage-h": `max(400px, min(calc(100dvh - ${full ? taken - 40 : taken}px), ${full ? 1100 : 720}px))` } as CSSProperties;
  const dim = cx("transition-opacity duration-300", asking ? "opacity-30" : quiet && rolling ? "opacity-40" : "opacity-100");
  const tools = { full, onFull: toggleFull, onSource: openSource, container: full ? area : null };

  return (
    <div
      ref={setArea}
      data-stage-area
      style={style}
      className={cx("flex min-h-full flex-col items-center gap-3 px-4 pb-6 pt-3 md:gap-4 md:pb-4 md:pt-4", full && "fixed inset-0 z-40 justify-center overflow-y-auto bg-bg")}
    >
      <header className="hidden h-11 max-w-[640px] text-center md:block">
        {brief && !["briefing", "spine", "drawing", "showcase"].includes(phase) && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.26 }} lang={language ?? undefined}>
            <h1 className="truncate text-[18px] font-semibold !leading-6">{brief.title}</h1>
            <p className="truncate text-[14px] !leading-5 text-text-2">{brief.brief}</p>
          </motion.div>
        )}
      </header>
      <div className="flex w-full items-center justify-center gap-5">
        <div className={cx("hidden md:block", dim)}>
          <LeftTools />
        </div>
        <div className="relative isolate z-20 aspect-[9/16] w-full max-w-[440px] md:h-[var(--stage-h)] md:w-auto md:max-w-none">
          <StageFrame container={full ? area : null} />
          <AnimatePresence>{["answering", "judging"].includes(phase) && <AnswerDock key="dock" />}</AnimatePresence>
        </div>
        <div className={cx("hidden md:block", dim)}>
          <RightTools {...tools} />
        </div>
      </div>
      {phone && (
        <div className={cx("flex w-full max-w-[440px] gap-2", dim)}>
          <LeftTools />
          <RightTools {...tools} />
        </div>
      )}
      {drill && (
        <div className="grid w-full max-w-[560px] justify-items-center gap-2 text-center">
          {rule && (
            <p className="w-full rounded-btn border border-violet bg-surface-1 px-4 py-2 text-body" role="status">
              <span className="font-semibold text-violet">
                {S.drill.ruleNow} {ruleIndex}:
              </span>{" "}
              <span lang="en">{rule.text}</span>
            </p>
          )}
          <p className="inline-flex items-center gap-2 text-body font-semibold">
            <Info size={18} strokeWidth={1.75} aria-hidden />
            {S.drill.label}
          </p>
        </div>
      )}
      <div className="w-full max-w-[470px]">
        <SceneTimeline />
      </div>
      {brief?.sample && origin === "live" && (
        <p className="max-w-[470px] text-center text-meta text-text-2">
          <span className="font-semibold">{S.status.sample}.</span> {drill ? S.drill.sampleNote : S.status.sampleWhy}
        </p>
      )}
      {drill && source && <SourceDrawer open={sourceOpen} onOpenChange={closeSource} source={source} rule={rule} container={full ? area : null} />}
    </div>
  );
}
