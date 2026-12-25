"use client";
import { Clock, Play } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { buildStory, FIXTURE_IDS, fixtureInfo, type FixtureId } from "@/fixtures/stories";
import { useMedia, useStill } from "@/lib/hooks/useMedia";
import { draw } from "@/lib/render/draw";
import { engine, showcaseAssets } from "@/lib/state/engine";
import { stillTimeline } from "@/lib/state/timeline";
import { LANGUAGE_NAMES, S } from "@/lib/strings";
import { cx } from "../common/Button";

const PREVIEW_MS = 3000;

/** Poster art comes from the same draw() as the stage. */
function Poster({ id, playing }: { id: FixtureId; playing: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const still = useStill();
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const { poster } = fixtureInfo(id);
    const { story, scenes } = buildStory(id);
    const assets = showcaseAssets(id);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(Math.max(200, canvas.clientWidth) * dpr);
    canvas.height = Math.round((canvas.width * 16) / 9);
    const live = playing && !still;
    const timeline = { ...stillTimeline(scenes[poster.scene], story, !live), durationMs: poster.tMs + PREVIEW_MS };
    let raf = 0;
    const from = performance.now();
    const tick = (now: number) => {
      const t = Math.min(PREVIEW_MS, now - from);
      draw(ctx, story, assets, timeline, poster.tMs + t);
      if (live && t < PREVIEW_MS) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [id, playing, still]);
  return <canvas ref={ref} aria-hidden className="absolute inset-0 size-full object-cover object-[50%_72%]" />;
}

function ShowcaseCard({ id, index }: { id: FixtureId; index: number }) {
  const [hover, setHover] = useState(false);
  const canHover = useMedia("(hover: hover)");
  const { native, mode, seconds } = fixtureInfo(id);
  const { story } = buildStory(id);
  const kind = mode === "drill" ? S.showcases.kindDrill : S.showcases.kindStory;
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return (
    <motion.li
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04, duration: 0.26, ease: [0.2, 0.8, 0.2, 1] }}
      className="w-[68vw] max-w-[270px] shrink-0 snap-start md:w-auto md:max-w-none"
    >
      <button
        type="button"
        onClick={() => void engine.openShowcase(id)}
        onPointerEnter={() => setHover(canHover)}
        onPointerLeave={() => setHover(false)}
        className="press group relative block aspect-[3/4] w-full overflow-hidden rounded-card border border-line text-left"
        aria-label={`${S.showcases.play}: ${story.title}. ${LANGUAGE_NAMES[native].english}, ${kind}, ${time}`}
      >
        <motion.span layoutId={`poster-${id}`} className="absolute inset-0 block overflow-hidden" style={{ borderRadius: 20 }}>
          <span className="absolute inset-0 transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transform-none">
            <Poster id={id} playing={hover} />
          </span>
        </motion.span>
        <span aria-hidden className="absolute inset-0 bg-linear-to-t from-[#0c0a0f] via-[#0c0a0f]/35 via-30% to-transparent to-60%" />
        <span className="absolute left-3 top-3 inline-flex h-7 items-center gap-1.5 rounded-full bg-[#0c0a0f]/80 px-2.5 text-meta font-medium text-[#f7f3ee]">
          <span className="size-2 rounded-full bg-[#3fcf8e]" />
          {S.showcases.ready}
        </span>
        <span className="absolute right-3 top-3 inline-flex h-7 items-center gap-1.5 rounded-full bg-[#0c0a0f]/80 px-2.5 text-meta font-medium text-[#f7f3ee]">
          <Clock size={14} strokeWidth={1.75} aria-hidden />
          {time}
        </span>
        <span aria-hidden className="absolute inset-0 grid place-items-center opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
          <span className="grid size-14 place-items-center rounded-full bg-[#ff8a3d] text-[#1b0f06]">
            <Play size={24} strokeWidth={1.75} fill="currentColor" className="translate-x-0.5" />
          </span>
        </span>
        <span className="absolute inset-x-4 bottom-4">
          <span lang={native} className="block text-[19px] font-semibold leading-7 text-[#f7f3ee]">
            {story.title}
          </span>
          <span className="block text-meta text-[#d6cfdb]">
            {LANGUAGE_NAMES[native].english} · {kind}
          </span>
        </span>
      </button>
    </motion.li>
  );
}

const FILTERS = [
  ["all", S.showcases.all],
  ["open", S.showcases.stories],
  ["drill", S.showcases.drills],
] as const;

export function ShowcaseGrid({ page }: { page?: boolean }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");
  const ids = FIXTURE_IDS.filter((id) => filter === "all" || fixtureInfo(id).mode === filter);
  return (
    <section aria-label={S.showcases.title}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        {page ? <span className="text-body text-text-2">{S.showcases.title}</span> : <h2 className="text-h2 font-semibold">{S.showcases.title}</h2>}
        <div role="group" aria-label={S.showcases.filter} className="flex gap-2">
          {FILTERS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
              className={cx("press min-h-11 rounded-full border px-4 text-body font-medium", filter === key ? "border-transparent bg-text text-bg" : "border-line bg-surface-2 text-text-2")}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <ul className={cx("no-bar -mx-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 py-1 md:mx-0 md:grid md:overflow-visible md:px-0", page ? "md:grid-cols-3 lg:grid-cols-4" : "md:grid-cols-4")}>
        {ids.map((id, i) => (
          <ShowcaseCard key={id} id={id} index={i} />
        ))}
      </ul>
    </section>
  );
}
