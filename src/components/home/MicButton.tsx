"use client";
import { Mic, Square } from "lucide-react";
import { motion } from "motion/react";
import type { RecorderState } from "@/lib/hooks/useRecorder";
import { S } from "@/lib/strings";
import { cx } from "../common/Button";

/** 80px of marigold. A mic when idle, a stop square while it listens. */
export function MicButton({
  size = 80,
  state,
  secondsLeft,
  disabled,
  shake,
  id,
  label,
  onPress,
}: {
  size?: number;
  state: RecorderState;
  secondsLeft: number;
  disabled?: boolean;
  /** Any new number gives one small shake. */
  shake?: number;
  id?: string;
  label: string;
  onPress: () => void;
}) {
  const recording = state === "recording";
  const asking = state === "requesting";
  const ending = recording && secondsLeft <= 5;
  const box = size + 24;
  return (
    <span className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      {!recording && !disabled && (
        <span aria-hidden className={cx("absolute rounded-full", asking ? "-inset-2 animate-spin border-4 border-line-strong border-t-accent motion-reduce:animate-none" : "halo inset-0 bg-accent")} />
      )}
      {recording && (
        <svg aria-hidden width={box} height={box} viewBox={`0 0 ${box} ${box}`} className="absolute -rotate-90">
          <circle cx={box / 2} cy={box / 2} r={size / 2 + 8} fill="none" stroke="var(--line-strong)" strokeWidth="4" />
          <circle className="ring-drain" pathLength={1} cx={box / 2} cy={box / 2} r={size / 2 + 8} fill="none" stroke={ending ? "var(--warn)" : "var(--accent)"} strokeWidth="4" />
        </svg>
      )}
      <motion.button
        key={shake}
        id={id}
        type="button"
        aria-label={label}
        disabled={disabled || asking || state === "processing"}
        onClick={onPress}
        animate={shake ? { x: [0, -6, 6, -6, 6, 0] } : undefined}
        transition={{ type: shake ? "tween" : "spring", duration: 0.4, stiffness: 320, damping: 28 }}
        whileTap={{ scale: 0.97 }}
        className={cx("relative grid size-full place-items-center rounded-full disabled:cursor-not-allowed", disabled ? "bg-surface-2 text-text-3" : "bg-accent text-accent-ink", state === "processing" && "opacity-60")}
      >
        {recording ? <Square size={size * 0.32} strokeWidth={0} fill="currentColor" aria-hidden /> : <Mic size={size * 0.38} strokeWidth={1.75} aria-hidden />}
      </motion.button>
      {ending && (
        <span aria-live="assertive" className="absolute -right-4 -top-4 grid size-9 place-items-center rounded-full border border-warn bg-surface-1 text-[16px] font-bold text-warn">
          <span className="sr-only">{S.composer.seconds(secondsLeft)}</span>
          <span aria-hidden>{secondsLeft}</span>
        </span>
      )}
    </span>
  );
}
