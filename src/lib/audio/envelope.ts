import { ENVELOPE_STEP } from "../state/timeline";

/** Loudness over time, scaled so an average syllable opens the mouth about halfway. */
export function envelopeOf(buffer: AudioBuffer): number[] {
  const data = buffer.getChannelData(0);
  const size = Math.max(1, Math.round((buffer.sampleRate * ENVELOPE_STEP) / 1000));
  const out: number[] = [];
  for (let at = 0; at < data.length; at += size) {
    let sum = 0;
    const end = Math.min(data.length, at + size);
    for (let i = at; i < end; i++) sum += data[i] * data[i];
    out.push(Math.sqrt(sum / Math.max(1, end - at)));
  }
  const sorted = [...out].sort((a, b) => a - b);
  const loud = sorted[Math.floor(sorted.length * 0.92)] || 1;
  return out.map((v, i) => {
    const smooth = (v * 2 + (out[i - 1] ?? v) + (out[i + 1] ?? v)) / 4;
    const k = smooth / loud;
    return k < 0.07 ? 0 : Math.min(1, Math.pow(k, 0.8));
  });
}
