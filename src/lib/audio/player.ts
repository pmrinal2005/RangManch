import type { Timeline } from "../state/timeline";
import { envelopeOf } from "./envelope";

export interface Clip {
  buffer: AudioBuffer;
  durationMs: number;
  envelope: number[];
  /** The encoded file, kept only for stories that can be saved on this device. */
  data?: ArrayBuffer;
}

type AudioWindow = Window & { webkitAudioContext?: typeof AudioContext };

/** Browsers refuse sound before the first tap. Asking first avoids a console warning. */
const tappedYet = () => navigator.userActivation?.hasBeenActive ?? true;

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
  private volume = 1;
  private stuck = { ctxTime: -1, since: 0 };
  /** Only decodes, never plays, so it needs no tap. */
  private decoder: OfflineAudioContext | null = null;
  /** A scene that is ready to play but waits for the first tap. */
  private startedAt = 0;
  private askedAt = -1;
  /** Context time when we gave up on the sound device, or null while it works. */
  private deafAt: number | null = null;
  private held: { timeline: Timeline; clips: Record<string, Clip | undefined> } | null = null;

  private context(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor = window.AudioContext ?? (window as AudioWindow).webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.ctx = new Ctor();
      this.gain = this.ctx.createGain();
      this.gain.gain.value = this.muted ? 0 : this.volume;
      this.gain.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  /** The voices' audio context, for ambient sound. Null before the first tap. */
  shared(): AudioContext | null {
    if (!this.ctx && !tappedYet()) return null;
    const ctx = this.context();
    return this.deafAt === null ? ctx : null;
  }

  /** Call from a tap, so the browser allows sound later on. */
  async unlock(): Promise<void> {
    const ctx = this.context();
    if (this.held) {
      const { timeline, clips } = this.held;
      this.held = null;
      this.play(timeline, clips);
      this.askedAt = performance.now();
      return;
    }
    this.askedAt = performance.now();
    if (ctx && ctx.state !== "running" && this.pausedAt === null) await ctx.resume().catch(() => undefined);
  }

  /**
   * Safari only lets sound start later if it was allowed inside a tap, and a
   * showcase starts after a page change. So the first tap anywhere opens the way.
   */
  prime() {
    if (this.held || this.pausedAt !== null) return;
    const ctx = this.context();
    if (ctx?.state === "suspended") void ctx.resume().catch(() => undefined);
  }

  async decode(data: ArrayBuffer): Promise<Clip | null> {
    try {
      this.decoder ??= new OfflineAudioContext(1, 1, 44_100);
      const buffer = await this.decoder.decodeAudioData(data.slice(0));
      return { buffer, durationMs: buffer.duration * 1000, envelope: envelopeOf(buffer) };
    } catch {
      return null;
    }
  }

  /** Runs the clock without sound: loading, holds and silent scenes. */
  startSilent() {
    this.stopSources();
    this.held = null;
    this.audioClock = false;
    this.pausedAt = null;
    this.base = performance.now();
  }

  /** `fromMs` starts part way through a scene, as when a transcript line is picked. */
  play(timeline: Timeline, clips: Record<string, Clip | undefined>, fromMs = 0) {
    this.stopSources();
    this.held = null;
    const voiced = timeline.lines.filter((l) => clips[l.id]);
    if (voiced.length && !this.ctx && !tappedYet()) {
      this.audioClock = false;
      this.pausedAt = 0;
      this.held = { timeline, clips };
      return;
    }
    const ctx = voiced.length ? this.context() : null;
    // A device that was plugged in since the last scene gets another chance.
    if (ctx && this.deafAt !== null && ctx.currentTime !== this.deafAt) this.deafAt = null;
    if (!ctx || !this.gain || this.deafAt !== null) {
      this.startSilent();
      this.base -= fromMs;
      return;
    }
    this.audioClock = true;
    this.pausedAt = null;
    this.startedAt = performance.now();
    this.stuck = { ctxTime: -1, since: this.startedAt };
    this.base = ctx.currentTime + 0.05 - fromMs / 1000;
    for (const line of voiced) {
      const clip = clips[line.id];
      if (!clip || line.startMs < fromMs) continue;
      const src = ctx.createBufferSource();
      src.buffer = clip.buffer;
      src.connect(this.gain);
      src.start(this.base + line.startMs / 1000);
      this.sources.push(src);
    }
    if (ctx.state !== "running") void ctx.resume().catch(() => undefined);
  }

  /** True when nothing has started, because this page has not been tapped yet. */
  get waiting(): boolean {
    return this.held !== null;
  }

  /** True when this computer has no working sound output. Captions carry the story. */
  get deaf(): boolean {
    return this.deafAt !== null;
  }

  /** True when the browser is holding sound back until the next tap. */
  get blocked(): boolean {
    return this.held !== null || (this.audioClock && this.pausedAt === null && this.ctx !== null && this.ctx.state !== "running");
  }

  now(): number {
    if (this.pausedAt !== null) return this.pausedAt;
    if (!this.audioClock || !this.ctx) return performance.now() - this.base;
    const t = this.ctx.currentTime;
    const wall = performance.now();
    if (t !== this.stuck.ctxTime) this.stuck = { ctxTime: t, since: wall };
    else {
      const running = this.ctx.state === "running";
      // Not running usually means the browser is waiting for a tap, and we wait with
      // it. Once that tap has come, sound that still does not start never will.
      const tapped = this.askedAt >= this.startedAt;
      const still = wall - (running ? this.stuck.since : Math.max(this.stuck.since, this.askedAt));
      if ((running && still > 900) || (!running && tapped && still > 2500)) {
        const at = Math.max(0, (t - this.base) * 1000);
        this.audioClock = false;
        this.deafAt = t;
        this.base = wall - at;
        return at;
      }
    }
    return Math.max(0, (t - this.base) * 1000);
  }

  pause() {
    if (this.pausedAt !== null) return;
    this.pausedAt = this.now();
    if (this.audioClock) void this.ctx?.suspend().catch(() => undefined);
  }

  resume() {
    if (this.held || this.pausedAt === null) return;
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
    if (this.gain && this.ctx) this.gain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
  }

  /** 0 to 1, for this device only (private rooms). */
  setVolume(volume: number) {
    this.volume = Math.min(1, Math.max(0, volume));
    this.setMuted(this.muted);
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
