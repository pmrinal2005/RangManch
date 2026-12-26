/**
 * Microphone capture. The recording lives in memory only until it is sent. It
 * is never written to storage and never offered as a download.
 */
export const MAX_RECORD_MS = 25_000;
const MIN_RECORD_MS = 600;
const QUIET = 0.012;

export type RecordResult = { kind: "ok"; blob: Blob } | { kind: "empty" } | { kind: "denied" } | { kind: "cancelled" };

const TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

/** "audio/webm;codecs=opus" becomes "audio/webm". */
export const cleanMime = (type: string) => type.split(";")[0].trim() || "audio/webm";

type AudioWindow = Window & { webkitAudioContext?: typeof AudioContext };

export class Recorder {
  private stream: MediaStream | null = null;
  private media: MediaRecorder | null = null;
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private chunks: Blob[] = [];
  private startedAt = 0;
  private peak = 0;
  private sampled = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private finish: ((r: RecordResult) => void) | null = null;
  private cancelled = false;

  static supported(): boolean {
    return typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== "undefined";
  }

  /** Asks for the mic. Only ever called from a tap. */
  async open(): Promise<boolean> {
    if (!Recorder.supported()) return false;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
      });
    } catch {
      return false;
    }
    if (this.cancelled) {
      this.release();
      return false;
    }
    return true;
  }

  /** Resolves when the user stops, at 25 seconds, or on cancel. */
  record(): Promise<RecordResult> {
    const stream = this.stream;
    if (!stream) return Promise.resolve({ kind: "denied" });
    const mimeType = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
    try {
      this.media = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    } catch {
      this.release();
      return Promise.resolve({ kind: "denied" });
    }
    const Ctor = window.AudioContext ?? (window as AudioWindow).webkitAudioContext;
    if (Ctor) {
      this.ctx = new Ctor();
      void this.ctx.resume().catch(() => undefined);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.72;
      this.ctx.createMediaStreamSource(stream).connect(this.analyser);
    }
    return new Promise((resolve) => {
      this.finish = resolve;
      const media = this.media as MediaRecorder;
      media.ondataavailable = (e) => {
        if (e.data.size) this.chunks.push(e.data);
      };
      media.onerror = () => this.settle({ kind: "empty" });
      media.onstop = () => {
        const ms = performance.now() - this.startedAt;
        const blob = new Blob(this.chunks, { type: cleanMime(media.mimeType || mimeType || "audio/webm") });
        if (this.cancelled) this.settle({ kind: "cancelled" });
        // iOS can leave the level meter suspended, reading pure silence. Only trust a meter that ran.
        else if (ms < MIN_RECORD_MS || blob.size < 200 || (this.sampled && this.ctx?.state === "running" && this.peak < QUIET)) this.settle({ kind: "empty" });
        else this.settle({ kind: "ok", blob });
      };
      this.startedAt = performance.now();
      media.start(250);
      this.timer = setTimeout(() => this.stop(), MAX_RECORD_MS);
    });
  }

  elapsed(): number {
    return this.startedAt ? Math.min(MAX_RECORD_MS, performance.now() - this.startedAt) : 0;
  }

  /** Fills `out` with live levels from 0 to 1, for the waveform bars. */
  levels(out: Float32Array): void {
    if (!this.analyser) {
      out.fill(0.1);
      return;
    }
    const wave = new Uint8Array(this.analyser.fftSize);
    this.analyser.getByteTimeDomainData(wave);
    let sum = 0;
    for (const v of wave) sum += ((v - 128) / 128) ** 2;
    this.peak = Math.max(this.peak, Math.sqrt(sum / wave.length));
    this.sampled = true;
    const freq = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(freq);
    const half = out.length / 2;
    for (let i = 0; i < out.length; i++) {
      // Low voices sit in the middle, so the bars grow outward from the orb.
      const d = Math.abs(i + 0.5 - half) / half;
      out[i] = freq[2 + Math.floor(d * 70)] / 255;
    }
  }

  stop() {
    clearTimeout(this.timer);
    if (this.media && this.media.state !== "inactive") this.media.stop();
    else this.settle({ kind: "empty" });
  }

  cancel() {
    this.cancelled = true;
    if (this.media && this.media.state !== "inactive") this.stop();
    else this.settle({ kind: "cancelled" });
  }

  private settle(r: RecordResult) {
    this.release();
    this.chunks = [];
    const done = this.finish;
    this.finish = null;
    done?.(r);
  }

  private release() {
    clearTimeout(this.timer);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.analyser = null;
    if (this.ctx) void this.ctx.close().catch(() => undefined);
    this.ctx = null;
  }
}
