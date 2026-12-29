"use client";
import { Check, Sparkles } from "lucide-react";
import { motion } from "motion/react";
import { SLOTS } from "@/lib/contracts";
import { ratioOf } from "@/lib/format";
import { engine, useApp } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { cx } from "../common/Button";
import { SceneStill } from "./SmallCanvas";

const THUMB = 42;

/** Endings stay behind a curtain until the answer has been judged. */
function Curtain() {
  return (
    <svg viewBox="0 0 60 60" className="absolute inset-0 size-full bg-[#241a2b]" aria-hidden>
      <path d="M22 60q0-22 8-22t8 22M30 24a6 6 0 1 1 0 12 6 6 0 0 1 0-12Z" fill="#120c16" />
      <path d="M0 0h25q-3 22-1 40-2 12-9 20H0Zm60 0H35q3 22 1 40 2 12 9 20h15Z" fill="#8f2f3f" />
      <path d="M8 4q-2 30-1 52M17 4q-2 26-3 50M52 4q2 30 1 52M43 4q2 26 3 50" stroke="#6d2130" strokeWidth="1.8" />
      <path d="M0 0h60v9q-10 8-20 0-10 8-20 0-10 8-20 0Z" fill="#a33a4b" />
    </svg>
  );
}

/** `compact` keeps every thumbnail one short height, whatever the picture's shape. */
export function Timeline({ compact }: { compact?: boolean }) {
  const { slots, slotScene, scenes, story, assetTick, phase, aspect, chapter, totalChapters, book, translating, outcome } = useApp();
  // Once judged, the endings stay open while the listener moves back through the scenes.
  const known = phase === "ending" || phase === "done" || Boolean(outcome);
  // Endings only belong to the last chapter.
  const shown = chapter < totalChapters - 1 ? SLOTS.filter((s) => !s.startsWith("ending")) : SLOTS;
  const tall = aspect === "9:16";
  const shape = tall ? undefined : { aspectRatio: String(ratioOf(aspect)) };
  const wideThumb = compact && ratioOf(aspect) >= 1 ? Math.round(THUMB * ratioOf(aspect)) : null;
  return (
    <div className="grid gap-2.5">
      {totalChapters > 1 && (
        <nav aria-label={S.chapter.list}>
          <ol className="flex flex-wrap justify-center gap-1.5">
            {Array.from({ length: totalChapters }, (_, i) => {
              const here = i === chapter;
              const reached = here || Boolean(book[i]);
              return (
                <li key={i}>
                  <button
                    type="button"
                    disabled={!here && (!reached || !engine.canReplay || Boolean(translating))}
                    aria-current={here ? "step" : undefined}
                    title={reached ? undefined : S.chapter.ahead}
                    onClick={() => engine.openChapter(i)}
                    className={cx("press min-h-9 rounded-full border px-3 text-meta font-bold disabled:cursor-default disabled:opacity-45", here ? "border-focus bg-focus text-focus-ink" : "border-line-strong text-text-2")}
                  >
                    {S.chapter.n(i + 1)}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
      )}
    <ol aria-label={S.timeline} className="flex w-full justify-center gap-1.5 sm:gap-2.5">
      {shown.map((slot, i) => {
        const status = slots[slot];
        const scene = slotScene[slot] ? scenes[slotScene[slot] as string] : undefined;
        const hidden = slot.startsWith("ending") && !known;
        const usable = !hidden && (status === "ready" || status === "played") && engine.canReplay;
        const words = hidden ? S.secret : S.slotState[status];
        const playing = status === "playing";
        return (
          <motion.li key={slot} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04, duration: 0.26 }} className={cx(compact ? "min-w-0" : "w-full", !compact && (tall || ratioOf(aspect) < 1 ? "max-w-[68px]" : "max-w-[112px]"))} style={compact ? { width: wideThumb ?? 56, flex: "0 1 auto" } : undefined}>
            <button type="button" disabled={!usable} onClick={() => engine.jump(slot)} aria-label={`${S.slots[slot]}: ${words}`} aria-current={playing ? "true" : undefined} title={words} className="group block w-full rounded-btn disabled:cursor-default">
              <span style={compact && !wideThumb ? { width: THUMB, height: THUMB } : shape} className={cx("relative mx-auto block overflow-hidden", tall && !compact && "aspect-square", " rounded-btn border bg-surface-2 transition-transform duration-150", playing ? "border-focus ring-2 ring-focus" : "border-line-strong", usable && "group-hover:-translate-y-0.5")}>
                {hidden ? (
                  <Curtain />
                ) : scene && story && status !== "waiting" ? (
                  <SceneStill scene={scene} story={story} tick={assetTick} aspect={aspect} />
                ) : (
                  <span aria-hidden className="absolute inset-1.5 rounded-chip border-2 border-dashed border-line-strong" />
                )}
                {status === "drawing" && !hidden && (
                  <span aria-hidden className="shimmer absolute inset-0 grid place-items-center bg-black/50 text-white">
                    <Sparkles size={18} strokeWidth={1.75} />
                  </span>
                )}
                {status === "played" && !hidden && (
                  <span aria-hidden className="absolute right-1 top-1 grid size-[18px] place-items-center rounded-full bg-ok text-bg">
                    <Check size={12} strokeWidth={3.5} />
                  </span>
                )}
                {playing && (
                  <span aria-hidden className="absolute inset-x-1.5 bottom-1.5 h-1 overflow-hidden rounded-full bg-black/60">
                    <span data-progress className="block size-full origin-left bg-[#ff8a3d]" style={{ transform: "scaleX(0)" }} />
                  </span>
                )}
              </span>
              <span className={cx("mt-1.5 block truncate text-center text-[11px] leading-[14px] sm:text-tiny", playing ? "font-bold text-text" : "font-medium text-text-2")}>{S.slots[slot]}</span>
            </button>
          </motion.li>
        );
      })}
    </ol>
    </div>
  );
}
