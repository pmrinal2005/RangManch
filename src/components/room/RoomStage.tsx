"use client";
/** Every device draws the same beat and starts it at the same moment. */
import { Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { BeatPayload } from "@/lib/companion/hostBeat";
import { base64Bytes } from "@/lib/companion/api";
import { StagePlayer, type Clip } from "@/lib/audio/player";
import type { Story } from "@/lib/contracts";
import { loadStageFont, stageFont } from "@/lib/fonts";
import { draw } from "@/lib/render/draw";
import { prepareAsset, type AssetMap } from "@/lib/render/sketch";
import { buildTimeline, PRESENT, type Timeline } from "@/lib/state/timeline";

export function RoomStage({ beat, playAt, title }: { beat: BeatPayload | null; playAt: number; title: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const player = useRef<StagePlayer | null>(null);
  const scene = useRef<{ story: Story; assets: AssetMap; timeline: Timeline; clips: Record<string, Clip> } | null>(null);
  const [needsTap, setNeedsTap] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [caption, setCaption] = useState("");

  useEffect(() => {
    const p = new StagePlayer();
    player.current = p;
    const prime = () => p.prime();
    window.addEventListener("pointerdown", prime);
    let raf = 0;
    let last = "";
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const el = canvas.current;
      const now = scene.current;
      const ctx = el?.getContext("2d");
      if (!el || !ctx || !now) return;
      const w = Math.max(1, Math.round(el.clientWidth * Math.min(2, window.devicePixelRatio || 1)));
      if (el.width !== w) {
        el.width = w;
        el.height = Math.round((w * 16) / 9);
      }
      const t = p.now();
      draw(ctx, now.story, now.assets, now.timeline, t);
      const line = now.timeline.lines.find((l) => t >= l.startMs && t < l.endMs);
      if (line && line.id !== last) {
        last = line.id;
        setCaption(line.text);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointerdown", prime);
      p.stop();
    };
  }, []);

  useEffect(() => {
    const p = player.current;
    if (!beat || !p) return;
    let live = true;
    let start: ReturnType<typeof setTimeout>;
    let check: ReturnType<typeof setTimeout>;
    void (async () => {
      const lang = beat.story.language;
      await loadStageFont(lang, beat.story.title);
      const clips: Record<string, Clip> = {};
      await Promise.all(
        Object.entries(beat.audio).map(async ([id, b64]) => {
          const clip = await p.decode(base64Bytes(b64));
          if (clip) clips[id] = clip;
        }),
      );
      if (!live) return;
      const assets: AssetMap = Object.fromEntries(beat.assets.map((a) => [a.id, prepareAsset(a)]));
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const arrivals = Object.fromEntries(beat.story.entities.map((e) => [e.assetId, PRESENT]));
      const timeline: Timeline = { ...buildTimeline(beat.scene, beat.story, clips, { font: stageFont(lang), arrivals, reduced }), lang };
      const begin = () => {
        if (!live) return;
        scene.current = { story: beat.story, assets, timeline, clips };
        const late = Math.max(0, Date.now() - playAt);
        // Arriving after it has finished shows the last frame without replaying over others.
        p.play(timeline, clips, Math.min(late, timeline.durationMs));
        check = setTimeout(() => live && setNeedsTap(p.waiting || p.blocked), 500);
      };
      start = setTimeout(begin, Math.max(0, playAt - Date.now()));
    })();
    return () => {
      live = false;
      clearTimeout(start);
      clearTimeout(check);
    };
    // A beat is played once; clock corrections must not restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beat]);

  const tap = async () => {
    const p = player.current;
    const now = scene.current;
    setNeedsTap(false);
    if (!p || !now) return;
    await p.unlock();
    // Join the others where they are, or hear it from the top if it is over.
    const late = Math.max(0, Date.now() - playAt);
    p.play(now.timeline, now.clips, late < now.timeline.durationMs - 1000 ? late : 0);
  };

  return (
    <div className="grid justify-items-center gap-2">
      <div className="relative aspect-[9/16] w-full max-w-[min(360px,calc(62dvh*9/16))] overflow-hidden rounded-stage border border-line-strong bg-[#1a141f]">
        <canvas ref={canvas} role="img" aria-label={title} className="block size-full" />
        {!beat && <p className="absolute inset-0 grid place-items-center p-6 text-center text-body font-semibold text-white">The stage is waiting for the first beat.</p>}
        {needsTap && (
          <button type="button" onClick={() => void tap()} className="absolute inset-0 grid place-items-center bg-black/65 text-[20px] font-extrabold text-white">
            🔊 Tap to hear scene
          </button>
        )}
      </div>
      <p aria-live="polite" className="sr-only">
        {caption}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={muted ? "Unmute this device" : "Mute this device"}
          aria-pressed={muted}
          onClick={() => {
            player.current?.setMuted(!muted);
            setMuted(!muted);
          }}
          className="press grid size-11 place-items-center rounded-btn border border-line-strong"
        >
          {muted ? <VolumeX size={18} aria-hidden /> : <Volume2 size={18} aria-hidden />}
        </button>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={volume}
          aria-label="Volume on this device"
          onChange={(e) => {
            const v = Number(e.target.value);
            setVolume(v);
            player.current?.setVolume(v);
          }}
          className="w-36 accent-[var(--focus)]"
        />
        {beat && (
          <button type="button" onClick={() => void tap()} className="press min-h-11 rounded-btn border border-line-strong px-3 text-meta font-bold">
            Hear again
          </button>
        )}
      </div>
    </div>
  );
}
