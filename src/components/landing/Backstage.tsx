"use client";
import * as Switch from "@radix-ui/react-switch";
import { Captions, KeyRound, Mic, PenLine, Volume2, type LucideIcon } from "lucide-react";
import { motion, useScroll } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useStill } from "@/lib/hooks/useMedia";
import { cx } from "../common/style";
import { ThemeToggle } from "../shell/ThemeToggle";
import { assetsOf, clockNow, paintBeat, told, useStage, viewFor, type Paint, type Speaking } from "./canvas";
import { CREW } from "./content";

const { story, scenes } = told("umbrella-elephant", "en");
type Part = "drawing" | "voice" | "mic";
const PARTS: { id: Part; name: string; Icon: LucideIcon; on: string; off: string }[] = [
  { id: "drawing", name: "Drawing", Icon: PenLine, on: "Kavin drew himself as usual.", off: "A labelled shape holds Kavin’s place." },
  { id: "voice", name: "Voice", Icon: Volume2, on: "Thumbi asks the question out loud.", off: "Captions carry the words instead." },
  { id: "mic", name: "Microphone", Icon: Mic, on: "You can answer out loud.", off: "You tap an answer instead." },
];

/** Pull the plug on any part and see what the audience sees. */
function Fallbacks() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const speaking = useRef<Speaking | null>(null);
  const still = useStill();
  const [up, setUp] = useState<Record<Part, boolean>>({ drawing: true, voice: true, mic: true });
  // When the drawing came back, so that it sketches itself in again.
  const back = useRef(0);

  useEffect(() => {
    const talk = () => (speaking.current = { id: "q", since: clockNow() });
    talk();
    const id = setInterval(talk, 5200);
    return () => clearInterval(id);
  }, []);

  const paint = useCallback<Paint>(
    (ctx, now) => {
      const assets = up.drawing ? assetsOf("umbrella-elephant") : { ...assetsOf("umbrella-elephant"), kavin: undefined };
      paintBeat(ctx, {
        story,
        assets,
        scene: scenes.q,
        now,
        still,
        speaking: up.voice ? speaking.current : null,
        sketch: up.drawing && back.current && !still ? { kavin: now - back.current } : undefined,
        font: getComputedStyle(document.body).fontFamily,
        view: viewFor(ctx.canvas, { x: 168, wide: 350, tall: 420, foot: 610 }),
      });
    },
    [up, still],
  );
  useStage(canvas, paint);

  const flip = (id: Part, on: boolean) => {
    if (id === "drawing" && on) back.current = clockNow();
    setUp((s) => ({ ...s, [id]: on }));
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
      <div className="flex flex-col justify-center">
        <h2 id="backstage-title" className="lp-title">
          Break something. The show goes on.
        </h2>
        <p className="lp-lead mt-5">Switch off any part of the theatre and watch what takes its place.</p>
        <ul className="mt-8">
          {PARTS.map(({ id, name, Icon, on, off }) => (
            <li key={id} className="border-t border-line last:border-b">
              <label className="flex min-h-[76px] cursor-pointer items-center gap-4 py-3">
                <Icon size={22} strokeWidth={1.75} aria-hidden className={up[id] ? "text-accent" : "text-text-3"} />
                <span className="flex-1">
                  <span className="block text-[18px] font-bold leading-6">{name}</span>
                  <span className="block text-body text-text-2">{up[id] ? on : off}</span>
                </span>
                <Switch.Root checked={up[id]} onCheckedChange={(v) => flip(id, v)} aria-label={name} className="relative h-8 w-14 shrink-0 rounded-full border border-line-strong bg-surface-2 transition-colors duration-150 data-[state=checked]:bg-accent">
                  <Switch.Thumb className="block size-6 translate-x-[3px] rounded-full bg-text transition-transform duration-200 ease-base data-[state=checked]:translate-x-[27px] data-[state=checked]:bg-accent-ink" />
                </Switch.Root>
              </label>
            </li>
          ))}
        </ul>
      </div>
      <div className="relative h-[clamp(460px,74svh,680px)] overflow-hidden rounded-stage border border-line-strong">
        <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full bg-[#5B82B8]" />
        <div className="absolute inset-x-4 bottom-4 flex flex-col items-center gap-3 md:bottom-6">
          <div key={String(up.voice)} className="lp-pop rounded-card bg-[#101013]/92 px-5 py-3 text-center text-[18px] font-bold leading-[1.35] text-white md:text-[21px]">
            {up.voice ? (
              <span className="flex h-7 items-center gap-1.5">
                <span className="sr-only">Playing with voice</span>
                {Array.from({ length: 17 }, (_, i) => (
                  <span key={i} aria-hidden className="lp-bar h-full w-1 rounded-full bg-[#ff8a3d]" style={{ animationDelay: `${(i * 137) % 700}ms` }} />
                ))}
              </span>
            ) : (
              story.question.text
            )}
          </div>
          <div key={`mic-${up.mic}`} className="lp-pop flex flex-wrap justify-center gap-2.5">
            {up.mic ? (
              <span className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#ff8a3d] px-5 text-[16px] font-bold text-[#1b0f06]">
                <Mic size={18} aria-hidden />
                Say your answer
              </span>
            ) : (
              [story.question.unsafeLabel, story.question.safeLabel].map((t) => (
                <span key={t} className="inline-flex min-h-12 items-center rounded-btn bg-white px-4 text-[16px] font-bold text-[#101013]">
                  {t}
                </span>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** The crew list, with a thread that runs down it as you read. */
function Crew() {
  const list = useRef<HTMLOListElement>(null);
  const { scrollYProgress } = useScroll({ target: list, offset: ["start 72%", "end 60%"] });
  return (
    <div className="mt-[18vh] grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
      <div className="lg:sticky lg:top-[18vh] lg:self-start">
        <h2 className="lp-title">
          Sarvam writes.
          <br />
          Code directs.
        </h2>
        <p className="lp-lead mt-5">Sarvam’s models decide who is on stage and what they say. Code decides where everyone stands, checks each drawing, and paints every frame the same way every time.</p>
        <p className="mt-4 max-w-[46ch] text-body text-text-2">Scenes and endings are written side by side, so the first scene can start while the rest is still on its way.</p>
      </div>
      <ol ref={list} className="relative pl-9 md:pl-12">
        <span aria-hidden className="absolute bottom-6 left-[7px] top-4 w-0.5 rounded bg-line-strong">
          <motion.span style={{ scaleY: scrollYProgress }} className="block size-full origin-top rounded bg-accent" />
        </span>
        {CREW.map((c) => (
          <motion.li key={c.model} initial={{ opacity: 0.5 }} whileInView={{ opacity: 1 }} viewport={{ margin: "0px 0px -34% 0px" }} transition={{ duration: 0.35 }} className="relative pb-9">
            <span aria-hidden className="absolute -left-9 top-1.5 size-4 rounded-full border-[3px] border-accent bg-bg md:-left-12" />
            <p className="text-[clamp(21px,2.1vw,28px)] font-bold leading-[1.25] tracking-[-0.01em]">{c.job}</p>
            <p className="mt-1.5 text-[16px] leading-6 text-text-2">
              <span className="font-bold text-accent">{c.model}.</span> {c.note}
            </p>
          </motion.li>
        ))}
      </ol>
    </div>
  );
}

const SIZES = [
  ["Small", "text-[17px]"],
  ["Medium", "text-[22px]"],
  ["Large", "text-[28px]"],
] as const;

/** Small comforts, each one working right here. */
function HouseRules() {
  const [size, setSize] = useState(1);
  return (
    <div className="mt-[14vh]">
      <h2 className="lp-title-sm">Your seat, your way.</h2>
      <div className="mt-8 grid gap-3.5 md:grid-cols-6">
        <div className="card flex min-h-[260px] flex-col p-6 md:col-span-4">
          <div role="group" aria-label="Caption size" className="flex gap-1.5">
            {SIZES.map(([name], i) => (
              <button key={name} type="button" aria-pressed={size === i} onClick={() => setSize(i)} className={cx("press min-h-11 rounded-btn px-4 text-body font-semibold", size === i ? "bg-primary text-primary-ink" : "text-text-2 hover:bg-surface-2 hover:text-text")}>
                {name}
              </button>
            ))}
          </div>
          <p className={cx("my-auto py-5 text-center font-bold !leading-[1.35] transition-[font-size] duration-200", SIZES[size][1])}>Come, come! I can fix any cycle!</p>
          <p className="flex items-center gap-2.5 text-body text-text-2">
            <Captions size={20} aria-hidden className="shrink-0 text-accent" />
            Captions in three sizes, for every reader.
          </p>
        </div>
        <div className="card flex flex-col justify-between gap-8 p-6 md:col-span-2">
          <span className="w-fit origin-top-left scale-[1.7]">
            <ThemeToggle />
          </span>
          <p className="text-[18px] font-bold leading-[1.35]">Night Stage or Storybook Morning. Press it and see.</p>
        </div>
        <div className="card p-6 md:col-span-2">
          <Mic size={24} strokeWidth={1.75} aria-hidden className="text-accent" />
          <p className="mt-5 text-[18px] font-bold leading-[1.35]">The mic opens only when you tap it.</p>
          <p className="mt-1.5 text-body text-text-2">It closes by itself after 25 seconds, and the recording is not stored.</p>
        </div>
        <div className="card p-6 md:col-span-4">
          <KeyRound size={24} strokeWidth={1.75} aria-hidden className="text-accent" />
          <p className="mt-5 text-[18px] font-bold leading-[1.35]">Bring your own Sarvam key if you have one.</p>
          <p className="mt-1.5 max-w-[56ch] text-body text-text-2">It stays in your browser, and so do your settings and your ten newest stories. The question on stage always waits until you are ready.</p>
        </div>
      </div>
    </div>
  );
}

export function Backstage() {
  return (
    <section id="backstage" aria-labelledby="backstage-title" className="mx-auto max-w-[1320px] px-5 pt-[18vh] md:px-8">
      <Fallbacks />
      <Crew />
      <HouseRules />
    </section>
  );
}
