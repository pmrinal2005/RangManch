"use client";
import { Captions, FileUp, Maximize2, Minimize2, Pause, Play, RotateCcw, Volume2, VolumeX, Waves } from "lucide-react";
import { engine, useApp } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { settings, useSettings } from "@/lib/storage/settings";
import { cx, IconButton } from "../common/Button";

/** Glass bar at the foot of the stage. It steps back while a story plays. */
export function ControlBar({ shown, full, onFull, onSource }: { shown: boolean; full: boolean; onFull: () => void; onSource?: () => void }) {
  const { paused, holding, muted, captions } = useApp();
  const live = engine.canReplay;
  const { ambience } = useSettings();
  const icon = { size: 20, strokeWidth: 1.75, "aria-hidden": true } as const;
  const tool = "!text-white hover:!bg-white/15";
  return (
    <div className={cx("absolute inset-x-0 bottom-2 z-20 flex justify-center transition-opacity duration-[260ms] focus-within:opacity-100", shown ? "opacity-100" : "pointer-events-none opacity-0")}>
      <div role="group" aria-label={S.tools.group} className="pointer-events-auto flex rounded-card border border-white/15 bg-black/65 p-0.5 backdrop-blur-md">
        <IconButton label={paused ? S.tools.play : S.tools.pause} aria-keyshortcuts="Space" disabled={!live} onClick={() => engine.togglePlay()} className={tool}>
          {paused ? <Play {...icon} fill="currentColor" /> : <Pause {...icon} fill="currentColor" />}
        </IconButton>
        <IconButton label={S.tools.replay} aria-keyshortcuts="r" disabled={!live || holding} onClick={() => engine.replayScene()} className={tool}>
          <RotateCcw {...icon} />
        </IconButton>
        <IconButton label={muted ? S.tools.unmute : S.tools.mute} aria-keyshortcuts="m" onClick={() => engine.toggleMute()} className={tool}>
          {muted ? <VolumeX {...icon} /> : <Volume2 {...icon} />}
        </IconButton>
        <IconButton label={ambience ? "Turn background sounds off" : "Turn background sounds on"} aria-pressed={ambience} onClick={() => settings.set({ ambience: !ambience })} className={cx(tool, !ambience && "!text-white/55")}>
          <Waves {...icon} />
        </IconButton>
        <IconButton label={captions ? S.tools.captionsOff : S.tools.captionsOn} aria-keyshortcuts="c" aria-pressed={captions} onClick={() => engine.toggleCaptions()} className={cx(tool, "relative", !captions && "!text-white/55")}>
          <Captions {...icon} />
          {captions && <span aria-hidden className="absolute bottom-1.5 h-0.5 w-4 rounded-full bg-white" />}
        </IconButton>
        <IconButton label={full ? S.tools.exitFull : S.tools.full} aria-keyshortcuts="f" onClick={onFull} className={tool}>
          {full ? <Minimize2 {...icon} /> : <Maximize2 {...icon} />}
        </IconButton>
        {onSource && (
          <IconButton label={S.tools.source} onClick={onSource} className={tool}>
            <FileUp {...icon} />
          </IconButton>
        )}
      </div>
    </div>
  );
}
