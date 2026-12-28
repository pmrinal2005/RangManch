/** Turns a recording or an uploaded file into a clean mono WAV, and checks it before any credit is spent. */
import { wav } from "../export/binary";

export const MIN_SECONDS = 8;
export const MAX_SECONDS = 15;
const RATE = 24_000;

export interface CheckedClip {
  blob: Blob;
  seconds: number;
  /** Why it cannot be used, or null when it is good. */
  problem: string | null;
  trimmed: boolean;
}

export function judge(samples: Float32Array, rate = RATE): string | null {
  const seconds = samples.length / rate;
  const size = Math.floor(rate * 0.03);
  const frames: number[] = [];
  let clipped = 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i];
    sum += v * v;
    if (Math.abs(v) >= 0.99) clipped++;
  }
  for (let at = 0; at + size <= samples.length; at += size) {
    let e = 0;
    for (let i = at; i < at + size; i++) e += samples[i] * samples[i];
    frames.push(Math.sqrt(e / size));
  }
  const sorted = [...frames].sort((a, b) => a - b);
  const loud = sorted[Math.floor(sorted.length * 0.9)] ?? 0;
  const quiet = sorted[Math.floor(sorted.length * 0.1)] ?? 0;
  const spoken = frames.filter((f) => f > Math.max(0.01, loud * 0.15)).length * 0.03;
  const rms = Math.sqrt(sum / Math.max(1, samples.length));
  if (rms < 0.006 || loud < 0.02) return "We could hardly hear anything. Move closer to the microphone and try again.";
  if (seconds < MIN_SECONDS) return `That was ${Math.round(seconds)} seconds. Please speak for 10 to 15 seconds.`;
  if (clipped / samples.length > 0.005) return "The sound is distorted (too loud). Hold the phone a little further away.";
  if (spoken < 5) return "There was a lot of silence. Keep talking for most of the recording.";
  if (quiet > 0.02 && loud / quiet < 3) return "There is a lot of background noise. Find a quieter spot and try again.";
  return null;
}

export async function prepareClip(source: Blob): Promise<CheckedClip> {
  const decoder = new OfflineAudioContext(1, 1, RATE);
  const decoded = await decoder.decodeAudioData(await source.arrayBuffer());
  // Decoding in a 24 kHz context already resamples. Fold any channels into one.
  const length = Math.min(decoded.length, MAX_SECONDS * decoded.sampleRate);
  const mono = new Float32Array(length);
  for (let c = 0; c < decoded.numberOfChannels; c++) {
    const data = decoded.getChannelData(c);
    for (let i = 0; i < length; i++) mono[i] += data[i] / decoded.numberOfChannels;
  }
  const bytes = wav({ sampleRate: decoded.sampleRate, length, getChannelData: () => mono });
  return {
    blob: new Blob([bytes as BlobPart], { type: "audio/wav" }),
    seconds: length / decoded.sampleRate,
    problem: judge(mono, decoded.sampleRate),
    trimmed: decoded.length > length,
  };
}
