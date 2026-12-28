/**
 * Soft ambient beds, synthesised on the spot: no files to download and nothing
 * to license. One bed per mood, cross-faded, always far quieter than speech and
 * quieter still while someone is talking. It shares the voices' audio context,
 * so pausing the story pauses the weather too.
 */
import type { Mood } from "../story/mood";

const LEVEL = 0.055;
const DUCKED = 0.022;
const FADE = 1.4;

interface Bed {
  mood: Mood;
  out: GainNode;
  stop: () => void;
}

export class Ambience {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private bed: Bed | null = null;
  private noise: AudioBuffer | null = null;
  private speaking = false;

  private setup(ctx: AudioContext) {
    if (this.ctx === ctx) return;
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = LEVEL;
    this.master.connect(ctx.destination);
    // Two seconds of brown-ish noise, looped.
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04;
      data[i] = last * 6 + (Math.random() * 2 - 1) * 0.06;
    }
    this.noise = buffer;
    this.bed = null;
  }

  private build(ctx: AudioContext, mood: Mood): Bed {
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(this.master!);
    const sources: AudioScheduledSourceNode[] = [];
    const wind = (type: BiquadFilterType, freq: number, gain: number, swell = 0, rate = 0.1) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = gain;
      src.connect(filter).connect(g).connect(out);
      if (swell) lfo(rate, gain * swell, g.gain);
      src.start();
      sources.push(src);
    };
    const tone = (freq: number, gain: number, type: OscillatorType = "sine", swell = 0, rate = 0.2) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = gain;
      osc.connect(g).connect(out);
      if (swell) lfo(rate, gain * swell, g.gain);
      osc.start();
      sources.push(osc);
    };
    const lfo = (rate: number, depth: number, target: AudioParam) => {
      const osc = ctx.createOscillator();
      osc.frequency.value = rate;
      const g = ctx.createGain();
      g.gain.value = depth;
      osc.connect(g).connect(target);
      osc.start();
      sources.push(osc);
    };

    if (mood === "rainy") {
      wind("highpass", 900, 1.4, 0.2, 0.17);
      wind("lowpass", 300, 0.6);
    } else if (mood === "market") {
      wind("bandpass", 520, 1.6, 0.6, 0.37);
      wind("bandpass", 1400, 0.5, 0.8, 0.71);
    } else if (mood === "tense") {
      tone(55, 0.35, "sine", 0.4, 0.13);
      tone(58.3, 0.25);
      wind("lowpass", 180, 0.6, 0.5, 0.08);
    } else if (mood === "alert") {
      // A slow, soft two-note reminder rather than a siren.
      tone(392, 0.07, "triangle", 1, 0.55);
      tone(523.25, 0.05, "triangle", 1, 0.55);
      wind("lowpass", 220, 0.5);
    } else if (mood === "curious") {
      tone(329.63, 0.05, "sine", 0.9, 0.23);
      tone(493.88, 0.035, "sine", 0.9, 0.31);
      wind("lowpass", 500, 0.5, 0.4);
    } else if (mood === "calm") {
      wind("lowpass", 420, 1, 0.7, 0.09);
      tone(196, 0.05, "sine", 0.5, 0.07);
      tone(293.66, 0.03, "sine", 0.5, 0.11);
    } else {
      tone(261.63, 0.045, "sine", 0.5, 0.12);
      tone(392, 0.028, "sine", 0.6, 0.17);
      wind("lowpass", 600, 0.35, 0.5, 0.2);
    }
    return {
      mood,
      out,
      stop: () => {
        for (const s of sources) {
          try {
            s.stop();
          } catch {
            // already stopped
          }
        }
        out.disconnect();
      },
    };
  }

  /** Null mood, or `on` false, fades to silence. */
  set(ctx: AudioContext | null, mood: Mood | null, on: boolean) {
    const want = on ? mood : null;
    if (!ctx) return;
    if (!want && !this.ctx) return;
    this.setup(ctx);
    if ((this.bed?.mood ?? null) === want) return;
    const now = ctx.currentTime;
    const old = this.bed;
    if (old) {
      old.out.gain.cancelScheduledValues(now);
      old.out.gain.setValueAtTime(old.out.gain.value, now);
      old.out.gain.linearRampToValueAtTime(0, now + FADE);
      setTimeout(old.stop, (FADE + 0.3) * 1000);
      this.bed = null;
    }
    if (!want) return;
    this.bed = this.build(ctx, want);
    this.bed.out.gain.setValueAtTime(0, now);
    this.bed.out.gain.linearRampToValueAtTime(1, now + FADE);
  }

  duck(speaking: boolean) {
    if (speaking === this.speaking || !this.ctx || !this.master) return;
    this.speaking = speaking;
    this.master.gain.setTargetAtTime(speaking ? DUCKED : LEVEL, this.ctx.currentTime, 0.18);
  }
}
