"use client";
import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { motion, useMotionValueEvent, useScroll, useTransform, type MotionValue } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { SAMPLE_PAGE } from "@/fixtures/stories";
import { useStill } from "@/lib/hooks/useMedia";
import { buttonStyle, cx } from "../common/style";
import { assetsOf, between, clockNow, paintBeat, told, useStage, viewFor, type Paint, type Speaking } from "./canvas";

const { story, scenes } = told("spill-in-bay-four", "en");
/** Each rule on the page, the scene it became, and the line spoken there. */
const BEATS = [
  { scene: "s1", line: "s1b" },
  { scene: "safe1", line: "safe1a" },
  { scene: "safe2", line: "safe2a" },
];
const RULES = SAMPLE_PAGE.page.blocks.filter((b) => b.style === "rule");
const START = 0.1;
const SPAN = 0.28;

/** One page on the left, its scenes on the right. Scrolling runs a marker down the rules. */
export function PageDrill() {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const speaking = useRef<Speaking | null>(null);
  const still = useStill();
  const [at, setAt] = useState(0);
  const { scrollYProgress: p } = useScroll({ target: root, offset: ["start start", "end end"] });
  useMotionValueEvent(p, "change", (v) => setAt(Math.min(2, Math.max(0, Math.floor((v - START) / SPAN)))));

  const beat = BEATS[at];
  const line = scenes[beat.scene].lines.find((l) => l.id === beat.line);
  useEffect(() => {
    speaking.current = { id: beat.line, since: clockNow() };
  }, [beat]);

  const paint = useCallback<Paint>(
    (ctx, now) => {
      const assets = assetsOf("spill-in-bay-four");
      const u = between(p.get(), START + at * SPAN, START + (at + 1) * SPAN);
      paintBeat(ctx, { story, assets, scene: scenes[beat.scene], now, still, speaking: speaking.current, entrance: 1, view: viewFor(ctx.canvas, { x: 186, wide: 350, tall: 430, foot: 616, push: still ? 0 : u * 0.06 }) });
    },
    [p, at, beat, still],
  );
  useStage(canvas, paint);

  return (
    <section ref={root} id="page-drill" aria-labelledby="page-drill-title" className="relative mt-[16vh] md:h-[380svh]">
      <div className="mx-auto flex max-w-[1320px] flex-col justify-center gap-6 px-5 pb-6 pt-[68px] md:sticky md:top-0 md:h-svh md:px-8">
        <div className="flex shrink-0 flex-wrap items-end justify-between gap-x-10 gap-y-4">
          <h2 id="page-drill-title" className="lp-title-sm max-w-[17em]">
            One page of rules becomes a drill people remember.
          </h2>
          <Link href="/drill" className={buttonStyle("primary", "min-h-12 px-5 !text-[16px]")}>
            <ShieldCheck size={18} aria-hidden />
            Try a safety drill
          </Link>
        </div>
        <div className="grid min-h-0 gap-5 md:h-[min(66svh,640px,60vw)] md:grid-cols-[auto_minmax(0,1fr)]">
          <div data-theme="paper" className="lp-page relative aspect-[0.74] overflow-hidden rounded-card border border-line bg-surface-1 text-text max-md:mx-auto max-md:w-full max-md:max-w-[420px] md:h-full">
            {SAMPLE_PAGE.page.blocks.map((b) => {
              const n = RULES.indexOf(b);
              return (
                <div key={b.text} className="absolute flex items-center" style={{ left: `${b.box[0] * 100}%`, top: `${b.box[1] * 100}%`, width: `${b.box[2] * 100}%`, height: `${b.box[3] * 100}%` }}>
                  {n < 0 ? (
                    <p className={cx(b.style === "title" ? "lp-page-title font-extrabold" : b.style === "heading" ? "lp-page-head font-bold" : "text-text-2")}>{b.text}</p>
                  ) : (
                    <Rule progress={p} n={n} text={b.text} lit={n === at} />
                  )}
                </div>
              );
            })}
          </div>
          <div className="relative min-h-[380px] overflow-hidden rounded-stage border border-line-strong md:min-h-0">
            <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full bg-[#dfe5ec]" />
            <div key={at} className="lp-pop absolute inset-x-4 bottom-4 rounded-card bg-[#101013]/92 px-5 py-4 text-white md:inset-x-6 md:bottom-6">
              <p className="text-[clamp(18px,1.9vw,25px)] font-bold leading-[1.3]">{line?.text}</p>
              <p className="mt-1.5 text-meta text-white/75 md:text-body">
                From the page: <mark className="rounded-[4px] bg-[#ddf34a] px-1.5 py-0.5 font-semibold text-[#14160a]">{RULES[at].text}</mark>
              </p>
            </div>
          </div>
        </div>
        <p className="shrink-0 text-body text-text-2">Upload a PDF, PNG or JPEG of up to 4 MB. Every scene links back to its line. It is a comprehension aid, not certification.</p>
      </div>
    </section>
  );
}

function Rule({ progress, n, text, lit }: { progress: MotionValue<number>; n: number; text: string; lit: boolean }) {
  const from = START + n * SPAN;
  const size = useTransform(progress, [from - 0.06, from + 0.1], ["0% 88%", "100% 88%"]);
  return (
    <p className={cx("transition-opacity duration-300", lit ? "font-bold" : "opacity-75")}>
      <motion.span style={{ backgroundSize: size }} className="lp-marker">
        {text}
      </motion.span>
    </p>
  );
}
