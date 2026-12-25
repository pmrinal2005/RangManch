"use client";
import { Check } from "lucide-react";
import { Fragment } from "react";
import { useApp } from "@/lib/state/engine";
import { stepIndex } from "@/lib/state/machine";
import { S } from "@/lib/strings";
import { cx } from "../common/Button";

/** Shows progress only. It is not a control. */
export function Stepper({ compact }: { compact?: boolean }) {
  const { phase } = useApp();
  const at = stepIndex(phase);
  const current = Math.min(at, 4);
  if (compact) {
    return (
      <div className="flex items-center gap-3">
        <div aria-hidden className="flex flex-1 gap-1.5">
          {S.steps.map((s, i) => (
            <span key={s} className="h-1 flex-1 overflow-hidden rounded-full bg-line-strong">
              <span className={cx("block size-full origin-left rounded-full transition-transform duration-500", i < at ? "bg-ok" : "bg-violet", i <= at ? "scale-x-100" : "scale-x-0")} />
            </span>
          ))}
        </div>
        <p className="text-meta font-semibold text-text" aria-label={S.stepOf(current + 1, S.steps[current])}>
          {S.steps[current]}
        </p>
      </div>
    );
  }
  return (
    <ol className="flex items-center" aria-label={S.stepOf(current + 1, S.steps[current])}>
      {S.steps.map((name, i) => {
        const done = i < at;
        const now = i === at;
        return (
          <Fragment key={name}>
            {i > 0 && (
              <li aria-hidden className="relative mx-1 h-0.5 w-3 overflow-hidden rounded-full bg-line-strong 2xl:mx-1.5 2xl:w-9">
                <span className={cx("absolute inset-0 origin-left bg-ok transition-transform duration-500", i <= at ? "scale-x-100" : "scale-x-0")} />
              </li>
            )}
            <li
              aria-current={now ? "step" : undefined}
              className={cx("flex h-8 items-center gap-1.5 rounded-full px-1 text-[14px] 2xl:pr-3 font-medium transition-colors", now ? "bg-surface-2 !pr-3 text-text" : done ? "text-text-2" : "text-text-3")}
            >
              <span
                className={cx(
                  "grid size-6 place-items-center rounded-full text-meta font-bold",
                  done ? "bg-ok text-bg" : now ? "bg-violet-fill text-white" : "border border-line-strong",
                )}
              >
                {done ? <Check size={14} strokeWidth={3} aria-hidden /> : i + 1}
              </span>
              <span className={cx(!now && "max-2xl:sr-only")}>{name}</span>
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}
