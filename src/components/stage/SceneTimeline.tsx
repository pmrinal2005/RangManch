"use client";
import { Check, PenLine } from "lucide-react";
import { motion } from "motion/react";
import { SLOTS } from "@/lib/contracts";
import { engine, useApp } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { cx } from "../common/Button";
import { SceneStill } from "./SmallCanvas";

const SHORT = { "scene-1": "Scene 1", "scene-2": "Scene 2", "scene-3": "Scene 3", question: "Question", "ending-1": "Ending 1", "ending-2": "Ending 2" } as const;

/** Endings stay behind a curtain until the answer has been judged. */
function Curtain() {
  return (
    <span aria-hidden className="absolute inset-0 bg-[#241a2b]">
      <svg viewBox="0 0 60 60" className="absolute inset-0 size-full" preserveAspectRatio="none">
        <path d="M0 0H26C22 20 25 40 14 60H0Z" fill="#8f2f3f" />
        <path d="M60 0H34C38 20 35 40 46 60H60Z" fill="#8f2f3f" />
        <path d="M0 0H60V10Q50 17 40 10Q30 17 20 10Q10 17 0 10Z" fill="#a33a4b" />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-[20px] font-bold text-[#fff3df]">?</span>
    </span>
  );
}

export function SceneTimeline() {
  const { slots, slotScene, scenes, story, assetTick, phase } = useApp();
  const known = ["ending", "done"].includes(phase);
  return (
    <ol aria-label={S.timeline} className="flex w-full justify-center gap-2 md:gap-3">
      {SLOTS.map((slot, i) => {
        const status = slots[slot];
        const ending = slot.startsWith("ending");
        const scene = slotScene[slot] ? scenes[slotScene[slot] as string] : undefined;
        const hidden = ending && !known;
        const usable = !hidden && ["ready", "playing", "played"].includes(status) && engine.canReplay;
        const words = hidden ? S.slotState.waiting : S.slotState[status];
        return (
          <motion.li key={slot} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04, duration: 0.26 }} className="w-full max-w-[64px]">
            <button type="button" disabled={!usable} onClick={() => engine.jump(slot)} aria-label={`${S.slots[slot]}: ${words}`} aria-current={status === "playing" ? "true" : undefined} className="group block w-full disabled:cursor-default">
              <span
                className={cx(
                  "relative block aspect-square overflow-hidden rounded-btn border bg-surface-2 transition-transform duration-150",
                  status === "playing" ? "border-violet ring-2 ring-violet" : "border-line-strong",
                  usable && "group-hover:-translate-y-0.5",
                )}
              >
                {hidden ? (
                  <Curtain />
                ) : scene && story && status !== "waiting" ? (
                  <SceneStill scene={scene} story={story} tick={assetTick} />
                ) : (
                  <span aria-hidden className="shimmer absolute inset-1 rounded-chip border-2 border-dashed border-line-strong" />
                )}
                {status === "drawing" && !hidden && (
                  <span aria-hidden className="absolute inset-0 grid place-items-center bg-black/45 text-white">
                    <PenLine size={20} strokeWidth={1.75} />
                  </span>
                )}
                {status === "played" && !hidden && (
                  <span aria-hidden className="absolute right-1 top-1 grid size-5 place-items-center rounded-full bg-ok text-bg">
                    <Check size={13} strokeWidth={3} />
                  </span>
                )}
                {status === "playing" && (
                  <span aria-hidden className="absolute inset-x-1.5 bottom-1.5 h-1 overflow-hidden rounded-full bg-black/50">
                    <span data-progress className="block size-full origin-left bg-[#ff8a3d]" style={{ transform: "scaleX(0)" }} />
                  </span>
                )}
              </span>
              <span className={cx("mt-1.5 block truncate text-center text-[11px] leading-[14px]", status === "playing" ? "font-semibold text-text" : "text-text-2")}>{SHORT[slot]}</span>
            </button>
          </motion.li>
        );
      })}
    </ol>
  );
}
