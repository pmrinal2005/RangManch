"use client";
import { ArrowDown, Mic } from "lucide-react";
import { motion, useMotionValueEvent, useScroll, useTransform } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePhone, useStill } from "@/lib/hooks/useMedia";
import { drawTheatre, type TroupeMember } from "@/lib/render/poster";
import { STUDIO } from "@/lib/routes";
import { cx } from "../common/style";
import { enterStage } from "../curtain/StageCurtain";
import { assetsOf, between, clamp, showcase, told, useStage, type Paint } from "./canvas";

type Spot = [slug: string, asset: string, x: number, y: number, scale: number, flip?: boolean];
const WIDE: Spot[] = [
  ["umbrella-elephant", "elephant", 0.775, 0.885, 0.5, true],
  ["umbrella-elephant", "kavin", 0.655, 0.94, 0.43, true],
  ["spill-in-bay-four", "ravi", 0.215, 0.9, 0.43],
  ["peacock-mechanic", "peacock", 0.43, 0.915, 0.6],
  ["peacock-mechanic", "meena", 0.545, 0.955, 0.48],
  ["kite-and-crow", "crow", 0.3, 0.955, 0.35],
  ["kite-and-crow", "anu", 0.875, 0.95, 0.42, true],
];
const TALL: Spot[] = [
  ["umbrella-elephant", "elephant", 0.74, 0.85, 0.36, true],
  ["peacock-mechanic", "peacock", 0.34, 0.87, 0.46],
  ["peacock-mechanic", "meena", 0.56, 0.91, 0.36],
  ["kite-and-crow", "crow", 0.17, 0.92, 0.25],
];

/** The company on the empty stage. The lamps follow the pointer. */
export function Company({ className, light = true }: { className?: string; light?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const still = useStill();
  const aim = useRef(0.5);
  const lamp = useRef(0.5);
  const born = useRef(0);

  useEffect(() => {
    if (!light || still) return;
    const follow = (e: PointerEvent) => {
      if (e.pointerType === "mouse") aim.current = 0.5 + (e.clientX / window.innerWidth - 0.5) * 0.62;
    };
    window.addEventListener("pointermove", follow, { passive: true });
    return () => window.removeEventListener("pointermove", follow);
  }, [light, still]);

  const paint = useCallback<Paint>(
    (ctx, now) => {
      if (!born.current) born.current = now || 1;
      const t = now - born.current;
      lamp.current += (aim.current - lamp.current) * 0.09;
      const spots = ctx.canvas.width / ctx.canvas.height < 1 ? TALL : WIDE;
      const troupe: TroupeMember[] = spots.map(([slug, asset, x, y, scale, flip], i) => ({
        asset: assetsOf(slug)[asset] as TroupeMember["asset"],
        palette: showcase(slug).palette,
        x,
        y,
        scale,
        flip,
        // Already half sketched on the first frame, so the stage is never empty.
        from: i * 260 - 700,
      }));
      drawTheatre(ctx, troupe, t, still, lamp.current);
    },
    [still],
  );
  useStage(ref, paint);
  return <canvas ref={ref} aria-hidden className={cx("block bg-[#17111c]", className)} />;
}

const IDEA = told("peacock-mechanic", "en").story.brief.split(" ");
const BARS = 44;

/** Full-bleed theatre that folds down into the studio's own screen and composer as you scroll. */
export function Hero() {
  const root = useRef<HTMLElement>(null);
  const still = useStill();
  const phone = usePhone();
  const { scrollYProgress: p } = useScroll({ target: root, offset: ["start start", "end end"] });
  const [heard, setHeard] = useState(0);
  const bars = useRef<HTMLDivElement>(null);

  const small = phone ? 0.9 : 0.7;
  const scale = useTransform(p, [0, 0.4], [1, small]);
  const drop = useTransform(p, [0, 0.4], ["0svh", phone ? "-7svh" : "8svh"]);
  const round = useTransform(p, [0, 0.12, 0.4], [0, 28, 34]);
  const wordsY = useTransform(p, [0, 0.26], ["0vh", "-16vh"]);
  const wordsFade = useTransform(p, [0.04, 0.22], [1, 0]);
  const wordsOff = useTransform(p, (v) => (v > 0.22 ? "none" : "auto"));
  const deskY = useTransform(p, [0.26, 0.48], ["70vh", "0vh"]);

  useMotionValueEvent(p, "change", (v) => {
    setHeard(Math.round(between(v, 0.5, 0.9) * IDEA.length));
    const el = bars.current;
    if (!el) return;
    // The waveform answers to the scroll, as the studio's answers to a voice.
    const loud = clamp(Math.sin(between(v, 0.46, 0.94) * Math.PI) * 1.4);
    el.childNodes.forEach((bar, i) => {
      const wave = Math.abs(Math.sin(i * 0.72 + v * 46) * Math.cos(i * 0.31 - v * 22));
      (bar as HTMLElement).style.transform = `scaleY(${0.14 + wave * loud * 0.86})`;
    });
  });

  return (
    <section ref={root} id="home" aria-label="Welcome" className={cx("relative", still ? "" : "h-[290svh]")}>
      <div className={cx("overflow-clip", still ? "relative" : "sticky top-0 h-svh")}>
        <motion.div style={still ? undefined : { scale, y: drop, borderRadius: round }} className={cx("origin-top overflow-hidden", still ? "h-svh" : "absolute inset-0 will-change-transform")}>
          <Company className="size-full" />
          <div aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_60%_46%_at_50%_30%,rgba(12,8,16,.72),transparent)]" />
        </motion.div>

        <motion.div
          style={still ? undefined : { y: wordsY, opacity: wordsFade, pointerEvents: wordsOff }}
          className="absolute inset-x-0 top-[clamp(88px,12.5svh,150px)] flex flex-col items-center px-5 text-center text-white"
        >
          <h1 className="lp-rise text-[clamp(42px,min(7vw,11.5svh),116px)] font-extrabold leading-[0.98] tracking-[-0.04em]">
            Speak any story.
            <br />
            Watch it come alive.
          </h1>
          <p className="lp-rise mt-[2svh] max-w-[52ch] text-balance text-[17px] leading-[1.45] text-white/85 [animation-delay:120ms] md:text-[20px]">
            It gets drawn, voiced and animated. Then a character asks you a question, and your answer changes the ending.
          </p>
          <div className="lp-rise mt-[2.6svh] flex flex-wrap justify-center gap-3 [animation-delay:220ms]">
            <button type="button" onClick={() => enterStage(STUDIO)} className="press inline-flex min-h-12 items-center gap-2 rounded-btn bg-white px-5 text-[16px] font-bold text-[#101013]">
              <Mic size={18} strokeWidth={2} aria-hidden />
              Enter the stage
            </button>
            <a href="#story" className="press inline-flex min-h-12 items-center gap-2 rounded-btn border border-white/30 bg-black/45 px-5 text-[16px] font-semibold text-white hover:border-white/60">
              Scroll through a story
              <ArrowDown size={18} strokeWidth={2} aria-hidden />
            </a>
          </div>
        </motion.div>

        <motion.div style={still ? undefined : { y: deskY }} className={cx("z-10 px-4", still ? "relative -mt-16 pb-10" : "absolute inset-x-0 bottom-[clamp(16px,4svh,44px)]")}>
          <div className="mx-auto w-full max-w-[920px] rounded-stage border border-line-strong bg-surface-1 px-5 pb-5 pt-6 text-center shadow-float md:px-10 md:pb-7">
            <p className="sr-only">For example: {IDEA.join(" ")}</p>
            <p aria-hidden className="mx-auto min-h-[2.7em] max-w-[30ch] text-balance text-[clamp(21px,2.7vw,32px)] font-bold leading-[1.3] tracking-[-0.015em]">
              {IDEA.map((w, i) => (
                <span key={i} className={cx("transition-colors duration-200", still || i < heard ? "text-text" : "text-text/20")}>
                  {w}{" "}
                </span>
              ))}
            </p>
            <div className="mt-4 flex items-center justify-center gap-5">
              <div ref={bars} aria-hidden className="flex h-12 min-w-0 flex-1 items-center justify-between overflow-hidden">
                {Array.from({ length: phone ? 22 : BARS }, (_, i) => (
                  <span key={i} className={cx("h-full w-[3px] rounded-full bg-accent", i % 2 ? "opacity-50" : "opacity-90")} style={{ transform: "scaleY(.14)" }} />
                ))}
              </div>
              <button type="button" onClick={() => enterStage(STUDIO)} aria-label="Open the studio and speak" className="press grid size-16 shrink-0 place-items-center rounded-full bg-accent text-accent-ink shadow-[0_0_0_9px_color-mix(in_srgb,var(--accent)_22%,transparent)]">
                <Mic size={26} strokeWidth={1.75} aria-hidden />
              </button>
              <p className="flex-1 text-left text-meta text-text-2 md:text-body">Say it the way you would tell a friend. No language menu, no account.</p>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
