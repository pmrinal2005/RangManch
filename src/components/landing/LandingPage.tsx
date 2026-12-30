"use client";
import { Menu, X } from "lucide-react";
import { motion, MotionConfig, useScroll } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";
import { STUDIO } from "@/lib/routes";
import { useSettings } from "@/lib/storage/settings";
import { applyTheme } from "@/lib/theme";
import { cx } from "../common/style";
import { enterStage } from "../curtain/StageCurtain";
import { AksharaDrift } from "../shell/AksharaDrift";
import { BrandMark } from "../shell/BrandMark";
import { ThemeToggle } from "../shell/ThemeToggle";
import { Backstage } from "./Backstage";
import { Finale, LandingFooter, Moments, Questions } from "./Closing";
import { NAV } from "./content";
import { STUDIO_HASHES } from "./entry";
import { Hero } from "./Hero";
import { Languages } from "./Languages";
import { PageDrill } from "./PageDrill";
import { ShowReel } from "./ShowReel";
import { StoryScroll } from "./StoryScroll";

const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** The studio's top bar, with the sections of this page and a thread of progress under it. */
function LandingNav() {
  const [now, setNow] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const { scrollYProgress } = useScroll();

  useEffect(() => {
    // Whichever section crosses a thin band in the upper third is the current one.
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setNow(e.target.id);
          else setNow((id) => (id === e.target.id ? null : id));
        }
      },
      { rootMargin: "-34% 0px -65% 0px" },
    );
    for (const [id] of NAV) {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);

  return (
    <header className="fixed inset-x-0 top-0 z-30 border-b border-line bg-bg/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
      <div className="grid h-[52px] grid-cols-[1fr_auto] items-center gap-3 px-3 md:px-5 lg:grid-cols-[1fr_auto_1fr]">
        <a href="#home" className="flex h-11 w-fit items-center gap-2 rounded-btn pr-2 text-[17px] font-extrabold" onClick={() => setOpen(false)}>
          <BrandMark size={25} />
          Rangmanch
        </a>
        <nav aria-label="Sections" className="max-lg:hidden">
          <ul className="flex gap-1">
            {NAV.map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} aria-current={now === id ? "true" : undefined} className={cx("press relative flex h-11 items-center rounded-full px-3.5 text-body font-semibold whitespace-nowrap", now === id ? "text-text" : "text-text-2 hover:text-text")}>
                  {now === id && <motion.span layoutId="landing-pill" transition={{ duration: 0.26, ease: [0.2, 0.8, 0.2, 1] }} aria-hidden className="absolute inset-x-0 inset-y-1 rounded-full bg-surface-2" />}
                  <span className="relative">{label}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-2 justify-self-end">
          <ThemeToggle />
          <button type="button" onClick={() => enterStage(STUDIO)} className="press inline-flex h-9 items-center rounded-full bg-primary px-4 text-meta font-bold whitespace-nowrap text-primary-ink hover:opacity-90">
            Enter the stage
          </button>
          <button type="button" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="landing-menu" onClick={() => setOpen((o) => !o)} className="press grid size-11 place-items-center rounded-btn text-text-2 hover:bg-surface-2 hover:text-text lg:hidden">
            {open ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
          </button>
        </div>
      </div>
      <motion.span aria-hidden style={{ scaleX: scrollYProgress }} className="absolute inset-x-0 -bottom-px block h-0.5 origin-left bg-accent" />
      {open && (
        <nav id="landing-menu" aria-label="Sections" className="border-t border-line bg-bg px-3 py-2 lg:hidden">
          <ul>
            {NAV.map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} onClick={() => setOpen(false)} className="flex min-h-12 items-center rounded-btn px-3 text-[17px] font-semibold hover:bg-surface-2">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  );
}

/** What everyone sees first. It is built from the studio's own drawings, stories and colours. */
export function LandingPage() {
  const router = useRouter();
  const { reduceMotion } = useSettings();

  /* A shared link to a studio section (for example /#showcases) goes straight there. */
  useEffect(() => {
    if (STUDIO_HASHES.includes(window.location.hash)) router.replace(`${STUDIO}${window.location.hash}`);
  }, [router]);
  /* Coming back from the drill in Light Mode, its paper theme gives way to the storybook one. */
  useBrowserLayoutEffect(() => applyTheme("/"), []);

  return (
    <MotionConfig reducedMotion={reduceMotion ? "always" : "user"}>
      <a href="#main" className="sr-only z-[90] rounded-btn bg-primary px-4 py-3 font-bold text-primary-ink focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to content
      </a>
      <AksharaDrift />
      <LandingNav />
      <main id="main" tabIndex={-1} className="lp-root outline-none">
        <Hero />
        <StoryScroll />
        <Languages />
        <PageDrill />
        <ShowReel />
        <Backstage />
        <Moments />
        <Questions />
        <Finale />
      </main>
      <LandingFooter />
    </MotionConfig>
  );
}
