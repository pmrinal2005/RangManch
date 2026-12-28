"use client";
import { Lock, Play, RotateCcw } from "lucide-react";
import { engine, useApp } from "@/lib/state/engine";
import { endingCount } from "@/lib/state/journey";
import { isTwistStep, verdictOfStep } from "@/lib/story/branch";
import { Button, cx } from "../common/Button";
import { Dialog } from "../common/Dialog";

const ICON = { choice: "✦", twist: "🎤", drawing: "✏️" } as const;

/** One fork and everything that grows from it. Indented, so it stays readable on a phone. */
function ForkNode({ code, road, onJump }: { code: string; road: string; onJump: (code: string, choose: boolean) => void }) {
  const { journey, totalChapters } = useApp();
  const fork = journey.forks[code];
  if (!fork) return null;
  const twists = Object.keys(journey.taken)
    .filter((p) => p.length === code.length + 1 && p.startsWith(code) && isTwistStep(p.slice(-1)))
    .map((p) => p.slice(-1));
  const last = code.length + 1 >= totalChapters;
  return (
    <div className="grid gap-2">
      <div className={cx("rounded-card border-2 p-3", road.startsWith(code) ? "border-accent bg-surface-2" : "border-line-strong")}>
        <p className="text-tiny font-bold text-text-2">
          Chapter {code.length + 1}
          {road.startsWith(code) ? " · on your path" : ""}
        </p>
        <p lang={fork.lang} dir="auto" className="text-body font-semibold !leading-[1.7]">
          {fork.question}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button className="!min-h-11 !px-3" icon={<RotateCcw size={15} aria-hidden />} onClick={() => onJump(code, true)}>
            Choose again here
          </Button>
          <Button look="quiet" className="!min-h-11 !px-3" icon={<Play size={15} aria-hidden />} onClick={() => onJump(code, false)}>
            Watch chapter
          </Button>
        </div>
      </div>
      <ul className="ml-3 grid gap-2.5 border-l-2 border-line-strong pl-3">
        {["s", "u", ...twists].map((step) => {
          const path = code + step;
          const taken = journey.taken[path];
          const mine = road.startsWith(path);
          const label = taken?.label ?? (verdictOfStep(step) === "safe" ? fork.safe : fork.unsafe);
          const found = journey.finished.includes(path);
          return (
            <li key={step} className="relative grid gap-2 before:absolute before:-left-3 before:top-5 before:h-0.5 before:w-3 before:bg-line-strong">
              <div className={cx("rounded-btn border px-3 py-2", mine ? "border-accent bg-accent/15" : taken ? "border-line-strong" : "border-dashed border-line-strong opacity-60")}>
                <p className="flex items-start gap-2 text-body font-bold !leading-[1.6]">
                  <span aria-hidden>{taken ? ICON[taken.kind] : "?"}</span>
                  <span lang={fork.lang} dir="auto" className="min-w-0 break-words">
                    {label}
                  </span>
                </p>
                <p className="text-tiny font-semibold text-text-2">
                  {mine ? "Your path" : taken ? "Explored" : "What if?"}
                  {last ? (found ? " · ending discovered" : " · ending locked") : ""}
                </p>
              </div>
              {!last && journey.forks[path] ? (
                <ForkNode code={path} road={road} onJump={onJump} />
              ) : (
                !taken && (
                  <button type="button" onClick={() => onJump(code, true)} className="press flex min-h-11 items-center gap-2 justify-self-start rounded-btn px-2 text-meta font-semibold text-text-2 underline underline-offset-4 hover:text-text">
                    <Lock size={14} aria-hidden /> Try this road
                  </button>
                )
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function StoryMap({ onClose }: { onClose: () => void }) {
  const { journey, totalChapters, book, chapter, decisions } = useApp();
  const played = book
    .slice(0, chapter + 1)
    .map((c) => c.step ?? "")
    .join("");
  // Before this visit reaches an ending, the last finished road is the one taken.
  const road = played.length === totalChapters || decisions.length ? played : (journey.finished[journey.finished.length - 1] ?? played);
  const count = endingCount(journey, totalChapters);
  const jump = (code: string, choose: boolean) => {
    onClose();
    engine.replayFrom(code, choose);
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title="What if? Story map" description={`${count.found} of ${count.total} endings discovered`} width="md:w-[min(720px,94vw)]">
      <div className="mb-3 h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={count.total} aria-valuenow={count.found} aria-label="Endings discovered">
        <div className="h-full bg-accent" style={{ width: `${(count.found / count.total) * 100}%` }} />
      </div>
      <div className="overflow-x-auto pb-2">
        <div className="min-w-[260px]">
          <ForkNode code="" road={road} onJump={jump} />
        </div>
      </div>
    </Dialog>
  );
}
