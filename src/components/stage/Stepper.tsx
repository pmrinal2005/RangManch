"use client";
import { Check } from "lucide-react";
import { Fragment } from "react";
import { useApp } from "@/lib/state/engine";
import { stepIndex } from "@/lib/state/machine";
import { S } from "@/lib/strings";
import { cx } from "../common/Button";

/** Shows progress only. It is not a control. */
export function Stepper({ compact }: { compact?: boolean }) {
  const { phase, chapter, totalChapters } = useApp();
  const part = totalChapters > 1 ? S.chapter.of(chapter + 1, totalChapters) : null;
  const at = stepIndex(phase);
  const current = Math.min(at, 4);
  const spoken = S.stepOf(current + 1, S.steps[current]) + (part ? `, ${part}` : "");
  if (compact) {
    return (
      <div className="flex items-center gap-3" role="img" aria-label={spoken}>
        <span aria-hidden className="flex flex-1 gap-1.5">
          {S.steps.map((s, i) => (
            <span key={s} className={cx("h-1 flex-1 rounded-full transition-colors duration-300", i < at ? "bg-ok" : i === at ? "bg-focus" : "bg-line-strong")} />
          ))}
        </span>
        <span aria-hidden className="min-w-14 text-right text-meta font-bold">
          {S.steps[current]}
          {part && <span className="text-text-2"> · {chapter + 1}/{totalChapters}</span>}
        </span>
      </div>
    );
  }
  return (
    <ol className="flex items-center gap-1" aria-label={spoken}>
      {S.steps.map((name, i) => {
        const done = i < at;
        const now = i === at;
        return (
          <Fragment key={name}>
            {i > 0 && <li aria-hidden className={cx("h-0.5 w-3 rounded-full transition-colors duration-300 xl:w-5", i <= at ? "bg-ok" : "bg-line-strong")} />}
            <li
              aria-current={now ? "step" : undefined}
              className={cx("flex h-8 items-center gap-1.5 rounded-full text-meta font-semibold transition-colors duration-300", now ? "bg-focus px-3 font-bold text-focus-ink" : "px-1.5", done ? "text-text-2" : !now && "text-text-3")}
            >
              {done && <Check size={15} strokeWidth={2.5} aria-hidden className="text-ok" />}
              {name}
              {done && <span className="sr-only"> (done)</span>}
            </li>
          </Fragment>
        );
      })}
      {part && (
        <li aria-hidden className="ml-1 whitespace-nowrap rounded-full border border-line-strong px-2 py-0.5 text-tiny font-bold text-text-2">
          {chapter + 1}/{totalChapters}
        </li>
      )}
    </ol>
  );
}
