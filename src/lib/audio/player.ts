import type { Timeline } from "../state/timeline";
import { envelopeOf } from "./envelope";

export interface Clip {
  buffer: AudioBuffer;
  durationMs: number;
  envelope: number[];
}

type AudioWindow = Window & { webkitAudioContext?: typeof AudioContext };

/**
 * Owns the clock. While voices play, scene time is AudioContext time, so the
 * mouth and captions can never drift from the sound. Silent scenes use the
 * system clock instead.
 */
export class StagePlayer {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private sources: AudioBufferSourceNode[] = [];
  private audioClock = false;
  private base = 0;
  private pausedAt: number | null = null;
  private muted = false;
  private stuck = { ctxTime: -1, since: 0 };

  private context(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor = window.AudioContext ?? (window as AudioWindow).webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.ctx = new Ctor();
      this.gain = this.ctx.createGain();
      this.gain.gain.value = this.muted ? 0 : 1;
      this.gain.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  /** Call from a tap, so the browser allows sound later on. */
  async unlock(): Promise<void> {
    const ctx = this.context();
    if (ctx && ctx.state !== "running" && this.pausedAt === null) await ctx.resume().catch(() => undefined);
  }

  async decode(data: ArrayBuffer): Promise<Clip | null> {
    const ctx = this.context();
    if (!ctx) return null;
    try {
      const buffer = await ctx.decodeAudioData(data.slice(0));
      return { buffer, durationMs: buffer.duration * 1000, envelope: envelopeOf(buffer) };
    } catch {
      return null;
    }
  }

  /** Runs the clock without sound: loading, holds and silent scenes. */
  startSilent() {
    this.stopSources();
    this.audioClock = false;
    this.pausedAt = null;
    this.base = performance.now();
  }

  play(timeline: Timeline, clips: Record<string, Clip | undefined>) {
    this.stopSources();
    const voiced = timeline.lines.filter((l) => clips[l.id]);
    const ctx = voiced.length ? this.context() : null;
    if (!ctx || !this.gain) {
      this.startSilent();
      return;
    }
    this.audioClock = true;
    this.pausedAt = null;
    this.stuck = { ctxTime: -1, since: performance.now() };
    this.base = ctx.currentTime + 0.05;
    for (const line of voiced) {
      const clip = clips[line.id];
      if (!clip) continue;
      const src = ctx.createBufferSource();
      src.buffer = clip.buffer;
      src.connect(this.gain);
      src.start(this.base + line.startMs / 1000);
      this.sources.push(src);
    }
    if (ctx.state !== "running") void ctx.resume().catch(() => undefined);
  }

  /** True when the browser is holding sound back until the next tap. */
  get blocked(): boolean {
    return this.audioClock && this.pausedAt === null && this.ctx !== null && this.ctx.state !== "running";
  }

  now(): number {
    if (this.pausedAt !== null) return this.pausedAt;
    if (!this.audioClock || !this.ctx) return performance.now() - this.base;
    const t = this.ctx.currentTime;
    const wall = performance.now();
    if (this.ctx.state === "running") {
      if (t !== this.stuck.ctxTime) this.stuck = { ctxTime: t, since: wall };
      else if (wall - this.stuck.since > 900) {
        // The sound device stopped moving. Keep the story going without it.
        const at = Math.max(0, (t - this.base) * 1000);
        this.audioClock = false;
        this.base = wall - at;
        return at;
      }
    } else {
      this.stuck.since = wall;
    }
    return Math.max(0, (t - this.base) * 1000);
  }

  pause() {
    if (this.pausedAt !== null) return;
    this.pausedAt = this.now();
    if (this.audioClock) void this.ctx?.suspend().catch(() => undefined);
  }

  resume() {
    if (this.pausedAt === null) return;
    const at = this.pausedAt;
    this.pausedAt = null;
    if (this.audioClock) {
      this.stuck.since = performance.now();
      void this.ctx?.resume().catch(() => undefined);
    } else {
      this.base = performance.now() - at;
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.gain && this.ctx) this.gain.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.02);
  }

  private stopSources() {
    for (const s of this.sources) {
      try {
        s.stop();
      } catch {
        // already finished
      }
      s.disconnect();
    }
    this.sources = [];
    // A paused scene suspends the context; the next scene needs it moving.
    if (this.pausedAt !== null && this.audioClock) void this.ctx?.resume().catch(() => undefined);
  }

  stop() {
    this.stopSources();
    this.startSilent();
  }
}
