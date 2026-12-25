"use client";
import { Mic, Square } from "lucide-react";
import { motion } from "motion/react";
import type { RecorderState } from "@/lib/hooks/useRecorder";
import { S } from "@/lib/strings";
import { cx } from "../common/Button";

/** The largest control in the app. Mic when idle, stop square while recording. */
export function MicOrb({
  size = 112,
  state,
  secondsLeft,
  disabled,
  shake,
  layoutId,
  id,
  label,
  onPress,
}: {
  size?: number;
  state: RecorderState;
  secondsLeft: number;
  disabled?: boolean;
  shake?: number;
  layoutId?: string;
  id?: string;
  label: string;
  onPress: () => void;
}) {
  const recording = state === "recording";
  const ending = recording && secondsLeft <= 5;
  const r = size / 2 + 8;
  const box = size + 24;
  return (
    <motion.div
      layoutId={layoutId}
      transition={{ type: "spring", stiffness: 320, damping: 28 }}
      className="relative grid shrink-0 place-items-center"
      style={{ width: size, height: size, borderRadius: size }}
    >
      {!recording && !disabled && (
        <span
          aria-hidden
          className={cx("absolute inset-0 rounded-full", state === "requesting" ? "animate-spin border-4 border-transparent border-t-accent motion-reduce:animate-none" : "halo bg-accent")}
          style={state === "requesting" ? { inset: -9 } : undefined}
        />
      )}
      {recording && (
        <svg aria-hidden width={box} height={box} viewBox={`0 0 ${box} ${box}`} className="absolute -rotate-90" style={{ left: -12, top: -12 }}>
          <circle cx={box / 2} cy={box / 2} r={r} fill="none" stroke="var(--line-strong)" strokeWidth="4" />
          <circle
            className="ring-drain"
            pathLength={1}
            cx={box / 2}
            cy={box / 2}
            r={r}
            fill="none"
            stroke={ending ? "var(--warn)" : "var(--accent)"}
            strokeWidth="4"
          />
        </svg>
      )}
      <motion.button
        key={shake}
        id={id}
        type="button"
        aria-label={label}
        disabled={disabled || state === "requesting" || state === "processing"}
        onClick={onPress}
        animate={shake ? { x: [0, -6, 6, -6, 6, 0] } : undefined}
        transition={{ duration: 0.4 }}
        whileTap={{ scale: 0.97 }}
        className={cx(
          "relative grid size-full place-items-center rounded-full bg-accent text-accent-ink disabled:cursor-not-allowed",
          disabled && "bg-surface-2 text-text-3",
          state === "processing" && "opacity-60",
        )}
      >
        {recording ? <Square size={size * 0.3} strokeWidth={0} fill="currentColor" aria-hidden /> : <Mic size={size * 0.38} strokeWidth={1.75} aria-hidden />}
      </motion.button>
      {ending && (
        <span aria-live="assertive" className="absolute -right-3 -top-3 grid size-9 place-items-center rounded-full border border-warn bg-surface-1 text-[16px] font-bold text-warn">
          <span className="sr-only">{S.mic.seconds(secondsLeft)}</span>
          <span aria-hidden>{secondsLeft}</span>
        </span>
      )}
    </motion.div>
  );
}
