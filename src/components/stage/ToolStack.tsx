"use client";
import { Languages, Maximize2, Pause, Play, RotateCcw, ScanText, Volume2, VolumeX, type LucideIcon } from "lucide-react";
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { engine, useApp } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { cx } from "../common/Button";
import { LanguagePicker } from "../common/LanguagePicker";

const Tool = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string; hotkey?: string }>(function Tool(
  { icon: Icon, label, hotkey, className, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      aria-keyshortcuts={hotkey}
      {...rest}
      className={cx("press grid h-14 min-w-14 flex-1 content-center justify-items-center gap-1 rounded-btn border border-transparent px-1 text-text disabled:opacity-40 md:h-[60px] md:w-[68px] md:flex-none", className)}
    >
      <Icon size={24} strokeWidth={1.75} aria-hidden />
      <span className="text-[11px] font-medium leading-[14px]">{label}</span>
    </button>
  );
});

export interface ToolProps {
  full: boolean;
  onFull: () => void;
  onSource: () => void;
  container: HTMLElement | null;
}

export function LeftTools() {
  const { paused, phase, holding } = useApp();
  const live = engine.canReplay;
  return (
    <div role="group" aria-label={S.tools.left} className="tools flex rounded-card p-1 max-md:flex-1 md:flex-col">
      <Tool icon={RotateCcw} label={S.tools.replay} hotkey="r" disabled={!live || holding} onClick={() => engine.replayScene()} />
      <Tool icon={paused ? Play : Pause} label={paused ? S.tools.play : S.tools.pause} hotkey="Space" disabled={!live || phase === "done"} onClick={() => engine.togglePlay()} />
    </div>
  );
}

export function RightTools({ full, onFull, onSource, container }: ToolProps) {
  const { muted, mode, translating, source } = useApp();
  return (
    <div role="group" aria-label={S.tools.right} className="tools flex rounded-card p-1 max-md:flex-[2] md:flex-col">
      <Tool icon={muted ? VolumeX : Volume2} label={muted ? S.tools.muted : S.tools.sound} hotkey="m" aria-pressed={!muted} onClick={() => engine.toggleMute()} />
      <Tool icon={Maximize2} label={full ? S.tools.exitFull : S.tools.full} hotkey="f" aria-pressed={full} onClick={onFull} />
      <LanguagePicker container={container}>
        <Tool icon={Languages} label={S.tools.language} disabled={!engine.canReplay || translating !== null} />
      </LanguagePicker>
      {mode === "drill" && source && <Tool icon={ScanText} label={S.tools.source} onClick={onSource} />}
    </div>
  );
}

