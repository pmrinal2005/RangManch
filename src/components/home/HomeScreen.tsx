"use client";
import { Clapperboard } from "lucide-react";
import { useEffect } from "react";
import { engine, useApp } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { Hero } from "./Hero";
import { ModeCards } from "./ModeCards";
import { ShowcaseGrid } from "./ShowcaseGrid";
import { VoiceComposer } from "./VoiceComposer";

export function HomeScreen() {
  const { exhausted } = useApp();
  useEffect(() => {
    // Quietly load the showcase voices, so they still play if the network drops.
    const id = setTimeout(() => void engine.preloadShowcases(), 1800);
    return () => clearTimeout(id);
  }, []);
  return (
    <div className="mx-auto grid w-full max-w-[960px] grid-cols-1 gap-8 px-4 pb-10 pt-8 md:px-8 md:pt-10">
      <Hero />
      {exhausted && (
        <>
          <div role="status" className="card flex items-center gap-4 p-5">
            <Clapperboard size={24} strokeWidth={1.75} aria-hidden className="shrink-0 text-accent" />
            <p>
              <span className="block text-body font-semibold">{S.quota.usedUp}</span>
              <span className="block text-body text-text-2">{S.quota.usedUpHint}</span>
            </p>
          </div>
          <ShowcaseGrid />
        </>
      )}
      <VoiceComposer />
      <ModeCards />
      {!exhausted && <ShowcaseGrid />}
    </div>
  );
}

export function ShowcasesScreen() {
  useEffect(() => {
    void engine.preloadShowcases();
  }, []);
  return (
    <div className="mx-auto grid w-full max-w-[1100px] grid-cols-1 gap-6 px-4 pb-10 pt-8 md:px-8">
      <header>
        <h1 className="text-hero-sm font-bold tracking-[-0.02em]">{S.showcases.pageTitle}</h1>
        <p className="mt-1 text-body text-text-2">{S.showcases.pageSub}</p>
      </header>
      <ShowcaseGrid page />
    </div>
  );
}
