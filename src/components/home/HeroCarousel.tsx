"use client";
import { ChevronLeft, ChevronRight, Mic, Pause, Play } from "lucide-react";
import { motion } from "motion/react";
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { SHOWCASES, type Showcase } from "@/fixtures/showcases";
import { useInView, usePageShown, usePhone, useStill } from "@/lib/hooks/useMedia";
import { engine, useApp } from "@/lib/state/engine";
import { askComposer, usePreviewTurn } from "@/lib/state/ui";
import { useSettings } from "@/lib/storage/settings";
import { LANGUAGE_NAMES, S } from "@/lib/strings";
import { buttonStyle, cx, IconButton } from "../common/Button";
import { AppLink } from "../shell/AppLink";
import { SceneCanvas, TheatreCanvas } from "./Art";

const SLIDES: (Showcase | null)[] = [null, ...SHOWCASES];
const N = SLIDES.length;
/** Shortest way round the circle: -2 to 2. */
const around = (d: number) => ((((d + 2) % N) + N) % N) - 2;

function SlideText({ slide }: { slide: Showcase | null }) {
  const words = "flex h-full flex-col items-start justify-end gap-2.5 px-5 pb-[calc(32px+var(--hero-h)*var(--arc)/2+34px)] pt-10 md:max-w-[56%] md:justify-center md:gap-4 md:pb-16 md:pl-[8%] md:pr-0 md:pt-6";
  if (!slide) {
    return (
      <div className={words}>
        <span className="inline-flex min-h-7 items-center rounded-full bg-highlight px-3 text-meta font-bold text-highlight-ink">{S.hero.pill}</span>
        <h2 className="text-balance text-hero-sm font-extrabold tracking-[-0.02em] text-white md:text-hero">{S.hero.title}</h2>
        <button type="button" onClick={() => askComposer({ kind: "mic" })} className="press inline-flex min-h-11 items-center gap-2 rounded-btn bg-white px-4 text-body font-bold text-[#101013]">
          <Mic size={18} strokeWidth={2} aria-hidden />
          {S.hero.try}
        </button>
      </div>
    );
  }
  return (
    <div className={words}>
      <span lang={slide.language} className="inline-flex min-h-7 items-center rounded-full border border-white/30 bg-black/55 px-3 text-meta font-semibold text-white">
        {LANGUAGE_NAMES[slide.language].native}
      </span>
      <h2 lang={slide.language} className={cx("text-balance text-hero-sm font-extrabold text-white md:text-hero", slide.language === "en" ? "tracking-[-0.02em]" : "!leading-[1.3] md:!text-[50px]")}>
        {slide.title}
      </h2>
      <AppLink href={`/showcase/${slide.slug}`} prefetch onClick={() => engine.setLaunch(`hero-${slide.slug}`)} className={buttonStyle("primary", "!bg-white !text-[#101013]")}>
        <Play size={18} strokeWidth={2} fill="currentColor" aria-hidden />
        {S.hero.watch}
      </AppLink>
    </div>
  );
}

export function HeroCarousel() {
  const [{ index, prev }, setPos] = useState({ index: 0, prev: 0 });
  const [playing, setPlaying] = useState(true);
  const [hover, setHover] = useState(false);
  const [focused, setFocused] = useState(false);
  const [drag, setDrag] = useState(0);
  const root = useRef<HTMLElement>(null);
  const grip = useRef<{ x: number; y: number; id: number } | null>(null);
  const seen = useInView(root, "0px", 0.3);
  const shown = usePageShown();
  const still = useStill();
  const phone = usePhone();
  const { autoplayHero } = useSettings();
  const { phase, dialog } = useApp();
  const quiet = phase === "home" || phase === "typing";
  const auto = autoplayHero && !still;
  const running = auto && playing && shown && !hover && !focused && !drag && seen && quiet && !dialog;
  const moving = usePreviewTurn("hero", seen && !still && playing && quiet);

  const go = (to: number) => setPos((p) => ({ index: ((to % N) + N) % N, prev: p.index }));
  const keys = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    go(index + (e.key === "ArrowRight" ? 1 : -1));
  };
  const down = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") grip.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const move = (e: PointerEvent) => {
    const g = grip.current;
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x;
    if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - g.y)) setDrag(dx);
  };
  const up = () => {
    grip.current = null;
    if (Math.abs(drag) > 44) go(index + (drag < 0 ? 1 : -1));
    setDrag(0);
  };
  const width = phone ? 100 : 68;
  const arrow = "glass press absolute top-1/2 z-10 -mt-[22px] !text-text rounded-full max-md:hidden hover:!bg-surface-2";

  return (
    <section
      ref={root}
      aria-roledescription="carousel"
      aria-label={S.hero.region}
      onKeyDown={keys}
      onPointerEnter={(e) => e.pointerType === "mouse" && setHover(true)}
      onPointerLeave={() => setHover(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setFocused(false)}
      className="relative"
    >
      <svg aria-hidden className="absolute size-0">
        <clipPath id="screen-curve" clipPathUnits="objectBoundingBox">
          <path d={phone ? "M0 0Q.5 .05 1 0V1Q.5 .95 0 1Z" : "M0 0Q.5 .09 1 0V1Q.5 .91 0 1Z"} />
        </clipPath>
      </svg>
      <div className="screen-curve relative touch-pan-y overflow-hidden bg-[#08080a]" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {SLIDES.map((slide, i) => {
          const d = around(i - index);
          // Coming round the back: jump instead of sliding across everything.
          const wraps = Math.abs(d - around(i - prev)) > 2;
          const here = d === 0;
          return (
            <div
              key={slide?.slug ?? "intro"}
              role="group"
              aria-roledescription="slide"
              aria-label={S.hero.of(i + 1, N)}
              aria-hidden={!here}
              inert={!here}
              className={cx("absolute inset-y-0 overflow-hidden", !drag && !wraps && "transition-[transform,opacity] duration-[600ms] ease-base", !phone && "rounded-stage")}
              style={{
                width: `${width}%`,
                left: `${(100 - width) / 2}%`,
                transform: `translate3d(calc(${d * 100}% + ${d * (phone ? 0 : 14) + drag}px), 0, 0)`,
                opacity: here ? 1 : Math.abs(d) === 1 ? (phone ? 1 : 0.35) : 0,
              }}
            >
              {slide && <motion.span layoutId={`hero-${slide.slug}`} aria-hidden className="absolute inset-0 bg-[#17111c]" />}
              {slide ? <SceneCanvas showcase={slide} words={phone ? "foot" : "side"} live={moving && here} className="absolute inset-0 size-full" /> : <TheatreCanvas words={phone ? "foot" : "side"} live={moving && here} className="absolute inset-0 size-full" />}
              <span aria-hidden className="absolute inset-0 bg-linear-to-t from-black/90 from-20% via-black/60 via-50% to-transparent to-75% md:bg-linear-to-r md:from-black/85 md:from-10% md:via-black/55 md:via-35% md:to-60%" />
              <div className={cx("absolute inset-0 transition-opacity duration-[260ms]", here ? "opacity-100" : "opacity-0")}>
                <SlideText slide={slide} />
              </div>
            </div>
          );
        })}
      </div>
      <IconButton label={S.hero.prev} side="right" onClick={() => go(index - 1)} className={cx(arrow, "left-5")}>
        <ChevronLeft size={20} strokeWidth={1.75} aria-hidden />
      </IconButton>
      <IconButton label={S.hero.next} side="left" onClick={() => go(index + 1)} className={cx(arrow, "right-5")}>
        <ChevronRight size={20} strokeWidth={1.75} aria-hidden />
      </IconButton>
      <div className="absolute inset-x-0 bottom-[calc(28px+var(--hero-h)*var(--arc)/2)] z-10 flex items-center justify-center">
        {SLIDES.map((slide, i) => (
          <button key={slide?.slug ?? "intro"} type="button" aria-label={S.hero.go(i + 1)} aria-current={i === index ? "true" : undefined} onClick={() => go(i)} className="grid h-11 min-w-6 place-items-center px-1">
            <span className={cx("relative block h-2 overflow-hidden rounded-full bg-white/45 transition-[width] duration-[260ms] ease-base", i === index ? "w-5" : "w-2")}>
              {i === index && (
                <span
                  key={index}
                  className={cx("absolute inset-0 rounded-full bg-white", auto && "dot-fill")}
                  style={{ animationPlayState: running ? "running" : "paused" }}
                  onAnimationEnd={() => go(index + 1)}
                />
              )}
            </span>
          </button>
        ))}
        {auto && (
          <IconButton label={playing ? S.hero.pause : S.hero.resume} onClick={() => setPlaying((p) => !p)} className="!text-white hover:!bg-black/50">
            {playing ? <Pause size={16} strokeWidth={2} fill="currentColor" aria-hidden /> : <Play size={16} strokeWidth={2} fill="currentColor" aria-hidden />}
          </IconButton>
        )}
      </div>
    </section>
  );
}
