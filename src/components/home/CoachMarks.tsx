"use client";
import { MessageSquare, Mic, Play, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState, useSyncExternalStore } from "react";
import { useApp } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { Button, cx } from "../common/Button";

const KEY = "rm-toured";
const ICONS: LucideIcon[] = [Mic, Play, MessageSquare];
const never = () => () => undefined;
const isNew = () => {
  try {
    return !localStorage.getItem(KEY);
  } catch {
    return false;
  }
};

/**
 * Three small notes on the first visit. They use the composer's empty corner,
 * or the top of the picture on phones, so the mic is never covered.
 */
export function CoachMarks() {
  const first = useSyncExternalStore(never, isNew, () => false);
  const { phase } = useApp();
  const [step, setStep] = useState(0);
  const [gone, setGone] = useState(false);
  const show = first && !gone && phase === "home";
  const end = () => {
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      // It may show once more next time. No harm done.
    }
    setGone(true);
  };
  const Icon = ICONS[step];
  const [title, text] = S.coach.steps[step];
  const last = step === S.coach.steps.length - 1;
  return (
      <AnimatePresence>
        {show && (
          <motion.aside
            aria-label={S.coach.label}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.26, delay: step ? 0 : 0.8 }}
            className="absolute z-20 rounded-card border border-line-strong bg-overlay p-3 shadow-float max-md:inset-x-3 max-md:top-5 md:bottom-3 md:right-3 md:w-[232px] lg:w-[272px]"
          >
            <div className="flex items-start gap-3" aria-live="polite">
              <span className="grid size-9 shrink-0 place-items-center rounded-btn bg-surface-2 text-accent">
                <Icon size={18} strokeWidth={1.75} aria-hidden />
              </span>
              <p className="min-w-0 flex-1">
                <span className="block text-body font-bold">
                  {step + 1}. {title}
                </span>
                <span className="block text-meta text-text-2">{text}</span>
              </p>
            </div>
            <div className="flex items-center justify-between">
              <span aria-hidden className="flex gap-1.5">
                {S.coach.steps.map(([name], i) => (
                  <span key={name} className={cx("h-1.5 rounded-full", i === step ? "w-4 bg-accent" : "w-1.5 bg-line-strong")} />
                ))}
              </span>
              <span className="flex">
                {!last && (
                  <Button look="quiet" onClick={end} className="!px-3 !text-meta">
                    {S.coach.skip}
                  </Button>
                )}
                <Button look="quiet" onClick={() => (last ? end() : setStep(step + 1))} className="!px-3 !text-meta !text-text">
                  {last ? S.coach.done : S.coach.next}
                </Button>
              </span>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
  );
}
