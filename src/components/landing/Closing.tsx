"use client";
import { Mic, Plus } from "lucide-react";
import Link from "next/link";
import { motion, useScroll, useTransform } from "motion/react";
import { useRef, useState } from "react";
import { useStill } from "@/lib/hooks/useMedia";
import { STUDIO } from "@/lib/routes";
import { LINKS } from "@/lib/strings";
import { cx } from "../common/style";
import { enterStage } from "../curtain/StageCurtain";
import { BrandMark } from "../shell/BrandMark";
import { FAQS, MOMENTS } from "./content";
import { Company } from "./Hero";

export function Moments() {
  return (
    <section id="moments" aria-labelledby="moments-title" className="mx-auto max-w-[1320px] px-5 pt-[18vh] md:px-8">
      <h2 id="moments-title" className="lp-title max-w-[12em]">
        Made for moments like these.
      </h2>
      <ul className="mt-12 grid gap-x-12 md:grid-cols-2">
        {MOMENTS.map((m) => (
          <motion.li key={m.who} initial={{ y: 26 }} whileInView={{ y: 0 }} viewport={{ once: true, margin: "0px 0px -8% 0px" }} transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }} className="border-t border-line-strong py-7">
            <h3 className="text-[24px] font-extrabold leading-[1.2] tracking-[-0.015em] md:text-[28px]">
              {m.who} <span className="font-semibold text-text-2">{m.where}</span>
            </h3>
            <p className="mt-3 max-w-[48ch] text-[17px] leading-[1.55] text-text-2">{m.text}</p>
          </motion.li>
        ))}
      </ul>
      <p className="mt-2 text-meta text-text-2">Illustrative scenes, not quotes from real users.</p>
    </section>
  );
}

export function Questions() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="questions" aria-labelledby="questions-title" className="mx-auto grid max-w-[1320px] gap-10 px-5 pt-[18vh] md:px-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
      <div className="lg:sticky lg:top-[18vh] lg:self-start">
        <h2 id="questions-title" className="lp-title">
          Plain answers.
        </h2>
        <p className="lp-lead mt-5">“Say any scene and get a drawn version” is the promise. Here is where it bends.</p>
      </div>
      <div>
        {FAQS.map(({ q, a }, i) => {
          const on = open === i;
          return (
            <div key={q} className="border-t border-line-strong last:border-b">
              <h3>
                <button type="button" id={`faq-q-${i}`} aria-expanded={on} aria-controls={`faq-a-${i}`} onClick={() => setOpen(on ? null : i)} className="flex min-h-[72px] w-full items-center justify-between gap-5 py-4 text-left text-[19px] font-bold leading-[1.3] md:text-[22px]">
                  {q}
                  <Plus size={24} strokeWidth={1.75} aria-hidden className={cx("shrink-0 text-accent transition-transform duration-200 ease-base", on && "rotate-45")} />
                </button>
              </h3>
              <div id={`faq-a-${i}`} role="region" aria-labelledby={`faq-q-${i}`} inert={!on} className="grid transition-[grid-template-rows] duration-300 ease-base" style={{ gridTemplateRows: on ? "1fr" : "0fr" }}>
                <div className="overflow-hidden">
                  <p className="max-w-[62ch] pb-7 text-[17px] leading-[1.6] text-text-2">{a}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** The last scroll draws the curtain on the tour and hands over the stage. */
export function Finale() {
  const root = useRef<HTMLElement>(null);
  const still = useStill();
  const { scrollYProgress: p } = useScroll({ target: root, offset: ["start start", "end end"] });
  const left = useTransform(p, [0, 0.72], ["-101%", "0%"]);
  const right = useTransform(p, [0, 0.72], ["101%", "0%"]);
  const fade = useTransform(p, [0.7, 0.88], [0, 1]);
  const rise = useTransform(p, [0.7, 0.88], [40, 0]);

  return (
    <section ref={root} id="enter-stage" aria-labelledby="finale-title" className={cx("relative mt-[18vh]", !still && "h-[230svh]")}>
      <div className={cx("overflow-clip bg-[#17111c]", still ? "relative h-svh" : "sticky top-0 h-svh")}>
        <Company light={false} className="absolute inset-0 size-full" />
        <motion.div aria-hidden style={still ? undefined : { x: left }} className="lp-drape absolute inset-y-0 left-0 w-[50.5%]" />
        <motion.div aria-hidden style={still ? undefined : { x: right }} className="lp-drape absolute inset-y-0 right-0 w-[50.5%]" />
        <svg aria-hidden viewBox="0 0 1200 90" preserveAspectRatio="none" className="absolute inset-x-0 top-0 h-[clamp(70px,13svh,120px)] w-full">
          <path d={`M0 0H1200V44${Array.from({ length: 12 }, (_, i) => `Q${1150 - i * 100} 118 ${1100 - i * 100} 44`).join("")}Z`} fill="#a33a4b" stroke="#6d2130" strokeWidth="5" />
        </svg>
        <motion.div style={still ? undefined : { opacity: fade, y: rise }} className="absolute inset-0 flex flex-col items-center justify-center px-5 pt-[8svh] text-center text-white">
          <h2 id="finale-title" className="text-[clamp(48px,min(9vw,16svh),136px)] font-extrabold leading-[0.96] tracking-[-0.045em]">
            The stage is yours.
          </h2>
          <p className="mt-5 max-w-[34ch] text-balance text-[18px] leading-[1.45] text-white/90 md:text-[21px]">Tell it about a peacock who fixes scooters, or a spill in bay four. Then decide what happens next.</p>
          <button type="button" onClick={() => enterStage(STUDIO)} className="press mt-9 grid size-24 place-items-center rounded-full bg-[#ff8a3d] text-[#1b0f06] shadow-[0_0_0_14px_rgba(255,138,61,.25)] md:size-28">
            <Mic size={40} strokeWidth={1.75} aria-hidden />
            <span className="sr-only">Enter the stage</span>
          </button>
          <p aria-hidden className="mt-7 text-[18px] font-bold">
            Enter the stage
          </p>
        </motion.div>
      </div>
    </section>
  );
}

const ITEM = "press inline-flex min-h-11 items-center rounded-btn px-2.5 text-meta font-semibold text-text-2 hover:text-text";

export function LandingFooter() {
  return (
    <footer className="relative flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-line bg-bg px-4 pb-[calc(20px+env(safe-area-inset-bottom))] pt-5 md:px-8">
      <p className="flex items-center gap-2.5 text-meta font-semibold text-text-2">
        <BrandMark size={22} />
        Made with Sarvam for the Sarvam Year-End Hackathon, Open Initiative track
      </p>
      <ul className="-mx-2.5 flex flex-wrap">
        <li>
          <Link href={STUDIO} prefetch={false} className={ITEM}>
            Studio
          </Link>
        </li>
        <li>
          <Link href="/room" prefetch={false} className={ITEM}>
            Invite friends
          </Link>
        </li>
        <li>
          <a href={LINKS.repo} target="_blank" rel="noreferrer" className={ITEM}>
            GitHub
          </a>
        </li>
      </ul>
    </footer>
  );
}
