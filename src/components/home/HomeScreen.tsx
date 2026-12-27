"use client";
import { Clapperboard, Mic } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { SHOWCASES } from "@/fixtures/showcases";
import { useInView } from "@/lib/hooks/useMedia";
import { engine, useApp } from "@/lib/state/engine";
import { askComposer } from "@/lib/state/ui";
import { S } from "@/lib/strings";
import { IconButton } from "../common/Button";
import { Skeleton } from "../common/Skeleton";
import { TopNav } from "../shell/TopNav";
import { CoachMarks } from "./CoachMarks";
import { Composer } from "./Composer";
import { DrillBand } from "./DrillBand";
import { Footer } from "./Footer";
import { HeroCarousel } from "./HeroCarousel";
import { TileRow } from "./TileRow";

const Gallery = dynamic(() => import("./Gallery"), {
  loading: () => (
    <div className="grid grid-cols-1 gap-3.5 pt-16 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 9 }, (_, i) => (
        <Skeleton key={i} className="aspect-video rounded-card" />
      ))}
    </div>
  ),
});

export function HomeScreen() {
  const { exhausted, online } = useApp();
  const router = useRouter();
  const composer = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const composerSeen = useInView(composer, "-90px 0px 0px 0px");
  const started = useInView(page, "0px 0px -100% 0px");

  useEffect(() => {
    // Quietly fetch the showcase pages and voices, so the stories still open and play if the network drops.
    const id = setTimeout(() => {
      for (const s of SHOWCASES) router.prefetch(`/showcase/${s.slug}`);
      router.prefetch("/story/new");
      void engine.preloadShowcases(SHOWCASES);
    }, 1800);
    return () => clearTimeout(id);
  }, [router]);

  return (
    <div ref={page} className="relative">
      <TopNav />
      <h1 className="sr-only">{S.hero.heading}</h1>
      <section id="home" aria-label={S.nav.home} className="relative">
        <HeroCarousel />
        <div className="under-hero px-4 md:px-6">
          {exhausted && online && (
            <p role="status" className="relative z-10 mx-auto mb-3 flex w-full max-w-[920px] items-center gap-3 rounded-card border border-line-strong bg-overlay p-4 shadow-float">
              <Clapperboard size={22} strokeWidth={1.75} aria-hidden className="shrink-0 text-accent" />
              <span>
                <span className="block text-body font-bold">{S.composer.usedUpTitle}</span>
                <span className="block text-body text-text-2">{S.composer.usedUp}</span>
              </span>
            </p>
          )}
          <div className="mx-auto w-full max-w-[920px] md:relative">
            <Composer root={composer} />
            <CoachMarks />
          </div>
          <p className="mx-auto mt-2.5 max-w-[920px] text-center text-meta text-text-2">{S.composer.rough}</p>
        </div>
      </section>
      <div className="mx-auto w-full max-w-[1240px] px-4 md:px-6">
        <section id="how" aria-label={S.nav.play} className="pt-3 max-md:scroll-mt-8">
          <TileRow />
        </section>
        <section id="showcases" aria-label={S.nav.showcases} className="pt-12">
          <Gallery />
        </section>
        <section id="drill" aria-label={S.nav.drill} className="pt-14">
          <DrillBand />
        </section>
      </div>
      <Footer />
      <span id="page-end" aria-hidden className="absolute bottom-0 size-px" />
      <AnimatePresence>
        {started && !composerSeen && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            className="fixed bottom-[calc(16px+env(safe-area-inset-bottom))] left-1/2 z-20 -ml-8 md:hidden"
          >
            <IconButton label={S.composer.float} onClick={() => askComposer({ kind: "mic" })} className="!size-16 !rounded-full !bg-accent !text-accent-ink shadow-float">
              <Mic size={26} strokeWidth={1.75} aria-hidden />
            </IconButton>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
