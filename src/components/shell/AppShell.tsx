"use client";
import dynamic from "next/dynamic";
import { MotionConfig } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { useMedia } from "@/lib/hooks/useMedia";
import { engine, useApp } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { cx } from "../common/Button";
import { Sheet } from "../common/Sheet";
import { Skeleton } from "../common/Skeleton";
import { Toasts } from "../common/Toast";
import { HomeScreen, ShowcasesScreen } from "../home/HomeScreen";
import { StageScreen } from "../stage/StageScreen";
import { BottomTabs } from "./BottomTabs";
import { HowItWorks } from "./HowItWorks";
import { LeftRail } from "./LeftRail";
import { RightPanelContent } from "./RightPanel";
import { TopBar } from "./TopBar";

const DrillScreen = dynamic(() => import("../drill/DrillScreen"), {
  loading: () => (
    <div className="mx-auto grid w-full max-w-[1180px] gap-6 px-4 pt-28 md:px-8 lg:grid-cols-3">
      <Skeleton className="h-96 rounded-card" />
      <Skeleton className="h-96 rounded-card" />
      <Skeleton className="h-96 rounded-card" />
    </div>
  ),
});

/** 3% grain, drawn once into a small tile. */
function Noise() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const ctx = c.getContext("2d");
    if (!ctx || !ref.current) return;
    const img = ctx.createImageData(128, 128);
    let seed = 7;
    for (let i = 0; i < img.data.length; i += 4) {
      seed = (seed * 16807) % 2147483647;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = seed % 256;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    ref.current.style.backgroundImage = `url(${c.toDataURL()})`;
  }, []);
  return <div ref={ref} className="noise" />;
}

export function AppShell() {
  const { view, mode, phase } = useApp();
  const [details, setDetails] = useState(false);
  const wide = useMedia("(min-width: 1280px)");
  const main = useRef<HTMLElement>(null);
  const shown = useRef(view);
  const paper = view === "drill" || (view === "stage" && mode === "drill");
  const asking = ["question", "answering", "judging"].includes(phase);
  const rolling = view === "stage" && ["playing", "question", "answering", "judging", "ending"].includes(phase);

  useEffect(() => engine.boot(), []);
  useEffect(() => {
    document.documentElement.dataset.theme = paper ? "paper" : "stage";
  }, [paper]);
  useEffect(() => {
    if (shown.current === view) return;
    shown.current = view;
    main.current?.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [view]);

  return (
    <MotionConfig reducedMotion="user">
      <a href="#main" className="sr-only z-[70] rounded-btn bg-accent px-4 py-3 font-semibold text-accent-ink focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        {S.nav.skip}
      </a>
      <div className="ambient" data-dim={rolling} aria-hidden>
        <Noise />
      </div>
      <div className="relative z-10 flex h-dvh">
        <LeftRail />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar onDetails={() => setDetails(true)} hasDetails={view !== "drill"} />
          <main id="main" ref={main} tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden outline-none">
            {view === "stage" ? <StageScreen /> : view === "drill" ? <DrillScreen /> : view === "showcases" ? <ShowcasesScreen /> : <HomeScreen />}
          </main>
          <BottomTabs />
        </div>
        {wide && view !== "drill" && (
          <aside aria-label={S.tools.details} className={cx("no-bar w-[320px] shrink-0 overflow-y-auto border-l border-line bg-surface-1 p-4 transition-opacity duration-300", asking && "opacity-30")}>
            <RightPanelContent />
          </aside>
        )}
      </div>
      {!wide && (
        <Sheet open={details} onOpenChange={setDetails} title={S.tools.details}>
          <RightPanelContent />
        </Sheet>
      )}
      <HowItWorks />
      <Toasts />
    </MotionConfig>
  );
}
