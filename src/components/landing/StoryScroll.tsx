"use client";
import { ArrowRight, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { AnimatePresence, motion, useMotionValueEvent, useScroll, useTransform } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { audioUrl } from "@/fixtures/stories";
import { usePhone, useStill } from "@/lib/hooks/useMedia";
import { SKETCH_MS } from "@/lib/render/sketch";
import { STUDIO } from "@/lib/routes";
import { estimateMs } from "@/lib/state/timeline";
import { cx } from "../common/style";
import { enterStage } from "../curtain/StageCurtain";
import { assetsOf, between, clockNow, paintBeat, told, useStage, viewFor, type Paint, type Speaking } from "./canvas";

const SLUG = "peacock-mechanic";
const { story, scenes } = told(SLUG, "en");

/** The acts, with the share of the scroll each one holds. The first is the sketch. */
const ACTS = [
  { id: "sketch", scene: "s1", label: "Drawing", from: 0, to: 0.24 },
  { id: "s1", scene: "s1", label: "Scene 1", from: 0.24, to: 0.4 },
  { id: "s2", scene: "s2", label: "Scene 2", from: 0.4, to: 0.58 },
  { id: "s3", scene: "s3", label: "Scene 3", from: 0.58, to: 0.76 },
  { id: "q", scene: "q", label: "Your turn", from: 0.76, to: 1 },
] as const;
const actAt = (p: number) => Math.max(0, ACTS.findLastIndex((a) => p >= a.from));

type Choice = "safe" | "unsafe";
const steps = (choice: Choice) => [`${choice}1`, `${choice}2`].flatMap((id) => scenes[id].lines.map((line) => ({ scene: id, line })));
const nameOf = (id: string) => story.entities.find((e) => e.id === id)?.name ?? "Narrator";
const HEROES = ["peacock", "cycle", "toolbox"];

/** The iris: the next scene opens as a circle over the last. */
function iris(ctx: CanvasRenderingContext2D, k: number, under: () => void, over: () => void) {
  if (k >= 1) return over();
  under();
  if (k <= 0) return;
  const { width: w, height: h } = ctx.canvas;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.62, Math.hypot(w, h) * 0.72 * k * k, 0, Math.PI * 2);
  ctx.clip();
  over();
  ctx.restore();
}

/** A finished showcase story, played by the scroll. It stops for the visitor's answer. */
export function StoryScroll() {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const still = useStill();
  const phone = usePhone();
  const { scrollYProgress: p } = useScroll({ target: root, offset: ["start start", "end end"] });
  const [act, setAct] = useState(0);
  const [lineId, setLineId] = useState<string | null>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [step, setStep] = useState(0);
  const [voice, setVoice] = useState(false);
  const speaking = useRef<Speaking | null>(null);
  const scene = useRef({ id: "", since: 0 });
  const player = useRef<HTMLAudioElement | null>(null);

  const ending = choice ? steps(choice) : null;
  const over = ending !== null && step >= ending.length;
  const current = ending ? ending[Math.min(step, ending.length - 1)] : null;
  const sceneId = current?.scene ?? ACTS[act].scene;
  const spoken = current ? (over ? null : current.line) : (scenes[sceneId].lines.find((l) => l.id === lineId) ?? null);

  const read = useCallback((v: number) => {
    const i = actAt(v);
    setAct(i);
    if (ACTS[i].id !== "q") {
      setChoice(null);
      setStep(0);
    }
    const a = ACTS[i];
    const lines = scenes[a.scene].lines;
    const u = between(v, a.from, a.to);
    if (a.id === "sketch") return setLineId(null);
    if (a.id === "q") return setLineId("q");
    // The iris opens first, then each line takes an equal share.
    setLineId(u < 0.2 ? null : lines[Math.min(lines.length - 1, Math.floor(((u - 0.2) / 0.8) * lines.length))].id);
  }, []);
  useMotionValueEvent(p, "change", read);

  const spokenId = spoken?.id ?? null;
  useEffect(() => {
    speaking.current = spokenId ? { id: spokenId, since: clockNow() } : null;
    player.current?.pause();
    const url = voice && spokenId ? audioUrl("peacock", "en", spokenId) : null;
    if (!url) return;
    const audio = (player.current ??= new Audio());
    audio.src = url;
    void audio.play().catch(() => undefined);
    return () => audio.pause();
  }, [spokenId, voice]);
  // Leaving the section ends the sound.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => !e.isIntersecting && player.current?.pause());
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!current || over) return;
    const id = setTimeout(() => setStep((s) => s + 1), Math.max(2600, estimateMs(current.line.text) + 500));
    return () => clearTimeout(id);
  }, [current, over]);

  const paint = useCallback<Paint>(
    (ctx, now) => {
      const assets = assetsOf(SLUG);
      const v = p.get();
      const beat = { story, assets, now, still, speaking: speaking.current };
      const tall = ctx.canvas.width < ctx.canvas.height;
      const cast = (id: string) => (id === "s1" ? (tall ? 160 : 170) : 184);

      if (choice) {
        if (scene.current.id !== sceneId) scene.current = { id: sceneId, since: now };
        const since = scene.current.since;
        const before = sceneId.endsWith("1") ? "q" : `${choice}1`;
        const view = viewFor(ctx.canvas);
        iris(
          ctx,
          still ? 1 : between(now, since, since + 620),
          () => paintBeat(ctx, { ...beat, scene: scenes[before], view, speaking: null, from: before === "q" ? undefined : since - 6000, length: 6000 }),
          () => paintBeat(ctx, { ...beat, scene: scenes[sceneId], view, from: still ? undefined : since, length: 5200 }),
        );
        return;
      }
      scene.current = { id: "", since: 0 };
      const i = actAt(v);
      const a = ACTS[i];
      const u = between(v, a.from, a.to);
      const view = viewFor(ctx.canvas, { x: cast(a.scene), push: still ? 0 : u * 0.05 });
      if (a.id === "sketch") {
        // Each drawing gets its own stretch of scroll: hero first, then the props.
        const sketch = Object.fromEntries(HEROES.map((id, n) => [id, between(u, 0.04 + n * 0.27, 0.46 + n * 0.24) * (SKETCH_MS + 60) - 20]));
        paintBeat(ctx, { ...beat, scene: scenes.s1, view, sketch, speaking: null, paper: 1 - between(u, 0.5, 0.92) });
        return;
      }
      const prior = ACTS[i - 1];
      iris(
        ctx,
        prior.scene === a.scene || still ? 1 : between(u, 0, 0.16),
        () => paintBeat(ctx, { ...beat, scene: scenes[prior.scene], view: viewFor(ctx.canvas, { x: cast(prior.scene), push: 0.05 }), entrance: 1, speaking: null }),
        () => paintBeat(ctx, { ...beat, scene: scenes[a.scene], view, entrance: still ? 1 : between(u, 0.06, 0.34) }),
      );
    },
    [p, choice, sceneId, still],
  );
  const wake = useStage(canvas, paint);
  useMotionValueEvent(p, "change", () => wake.current());

  const goTo = (i: number) => {
    const el = root.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const at = ACTS[i].from + (ACTS[i].to - ACTS[i].from) * 0.5;
    window.scrollTo({ top: top + at * (el.offsetHeight - window.innerHeight), behavior: still ? "auto" : "smooth" });
  };
  const choose = (c: Choice) => {
    setStep(0);
    setChoice(c);
  };

  const titleFade = useTransform(p, [0.01, 0.14, 0.2], [1, 1, 0]);
  const titleY = useTransform(p, [0.1, 0.2], ["0vh", "-6vh"]);

  return (
    <section ref={root} id="story" aria-label="Scroll through a story" className="relative h-[720svh]">
      <div className="sticky top-0 flex h-svh flex-col px-3 pb-3 pt-[64px] md:px-5 md:pb-5 md:pt-[68px]">
        <div className="relative min-h-0 flex-1 overflow-hidden rounded-stage border border-line-strong bg-[#FFF8EA]">
          <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full" />

          <motion.div style={{ opacity: titleFade, y: titleY }} className="pointer-events-none absolute left-5 top-6 max-w-[11em] text-[clamp(34px,5.4vw,80px)] font-extrabold leading-[1] tracking-[-0.035em] text-[#2A1B3D] max-md:pt-14 md:left-12 md:top-12">
            <h2>Keep scrolling. You are drawing this.</h2>
          </motion.div>

          <button
            type="button"
            aria-pressed={voice}
            onClick={() => setVoice((on) => !on)}
            className="press absolute right-3 top-3 z-10 inline-flex min-h-11 items-center gap-2 rounded-btn bg-black/70 px-4 text-body font-semibold text-white hover:bg-black/85 md:right-5 md:top-5"
          >
            {voice ? <Volume2 size={18} aria-hidden /> : <VolumeX size={18} aria-hidden />}
            {voice ? "Voices on" : "Turn on voices"}
          </button>

          <div className="absolute inset-x-3 bottom-3 z-10 flex flex-col items-center gap-3 md:bottom-6">
            <AnimatePresence mode="popLayout" initial={false}>
              {spoken && (
                <motion.p
                  key={spoken.id}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }}
                  className="max-w-[34em] rounded-card bg-[#101013]/90 px-5 py-3 text-center text-[clamp(18px,2vw,26px)] font-bold leading-[1.3] text-white"
                >
                  <span className="mr-2 text-[#ff8a3d]">{nameOf(spoken.who)}</span>
                  {spoken.text}
                </motion.p>
              )}
            </AnimatePresence>

            {ACTS[act].id === "q" && !choice && (
              <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, duration: 0.3 }} className="grid w-full max-w-[640px] gap-2.5 sm:grid-cols-2">
                {(["unsafe", "safe"] as const).map((c) => (
                  <button key={c} type="button" onClick={() => choose(c)} className="press min-h-14 rounded-btn bg-white px-5 text-[17px] font-bold text-[#101013] hover:bg-highlight">
                    {c === "safe" ? story.question.safeLabel : story.question.unsafeLabel}
                  </button>
                ))}
              </motion.div>
            )}

            {over && choice && (
              <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-[640px] rounded-card bg-[#101013]/92 p-4 text-center text-white md:p-5">
                <p className="text-[20px] font-extrabold leading-snug md:text-[24px]">{choice === "safe" ? "You kept Meena safe." : "Meena landed on grass this time."}</p>
                <p className="mt-1 text-body text-white/75">In the studio you can say your answer out loud, too.</p>
                <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                  <button type="button" onClick={() => choose(choice === "safe" ? "unsafe" : "safe")} className="press inline-flex min-h-12 items-center justify-center gap-2 rounded-btn border border-white/25 px-4 font-semibold hover:border-white/60">
                    <RotateCcw size={17} aria-hidden />
                    See the other ending
                  </button>
                  <button type="button" onClick={() => enterStage(STUDIO)} className="press inline-flex min-h-12 items-center justify-center gap-2 rounded-btn bg-[#ff8a3d] px-4 font-bold text-[#1b0f06]">
                    Tell your own
                    <ArrowRight size={18} aria-hidden />
                  </button>
                </div>
              </motion.div>
            )}
          </div>
        </div>

        <ol aria-label="Parts of the story" className="mt-3 grid shrink-0 grid-cols-5 gap-1.5 md:gap-3">
          {ACTS.map((a, i) => (
            <li key={a.id}>
              <button type="button" onClick={() => goTo(i)} aria-current={i === act ? "step" : undefined} className={cx("press block min-h-11 w-full text-left text-meta font-semibold", i === act ? "text-text" : "text-text-2 hover:text-text")}>
                <ActBar progress={p} from={a.from} to={a.to} />
                <span className="mt-2 block truncate">{phone ? a.label.replace("Scene ", "") : a.label}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function ActBar({ progress, from, to }: { progress: ReturnType<typeof useScroll>["scrollYProgress"]; from: number; to: number }) {
  const scaleX = useTransform(progress, [from, to], [0, 1]);
  return (
    <span aria-hidden className="block h-1 overflow-hidden rounded-full bg-line-strong">
      <motion.span style={{ scaleX }} className="block size-full origin-left rounded-full bg-accent" />
    </span>
  );
}
