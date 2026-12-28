/** Takes a recorded reel through Content Studio dubbing. A job is remembered, so Retry never pays twice for it. */
import type { Lang } from "../contracts";
import { delay } from "../api";
import { getApiKey } from "../storage/apiKey";
import { UPLOAD_CHUNK } from "./dubLimits";
import type { Reel } from "./reel";

export class DubError extends Error {
  constructor(
    public code: string,
    public detail = "",
  ) {
    super(code);
  }
}

export const DUB_PROBLEMS: Record<string, string> = {
  "need-key": "Dubbing needs a Sarvam API key.",
  "bad-key": "Sarvam rejected the API key. Check it and try again.",
  "no-access": "This Sarvam key does not have dubbing switched on.",
  quota: "Today's shared allowance cannot cover this dub. Add your own Sarvam key, or download the original reel.",
  "too-long": "This reel is longer than the dubbing limit. You can still download it in its original language.",
  busy: "Sarvam is busy. Wait a moment and retry.",
  timeout: "Dubbing is taking longer than usual. Retry to check on the same job again.",
  failed: "The dubbing studio could not dub this reel.",
  network: "The connection dropped. Check your network and retry.",
  unavailable: "The dubbing service is not answering right now.",
};

export interface DubJob {
  jobId: string;
  token: string;
  upload: string;
  direct: string | null;
  stage: "created" | "uploaded" | "started";
}

export interface Dubbed {
  video: Blob;
  srt: string | null;
}

export interface DubStep {
  step: 2 | 3 | 4;
  note: string;
}

const auth = (): Record<string, string> => (getApiKey() ? { "x-sarvam-key": getApiKey() } : {});

async function post(url: string, body: BodyInit, headers: Record<string, string>, signal: AbortSignal, ms = 60_000): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { ...auth(), ...headers }, body, signal: AbortSignal.any([signal, AbortSignal.timeout(ms)]) });
  } catch {
    signal.throwIfAborted();
    throw new DubError("network");
  }
  if (res.ok) return res;
  const why = (await res.json().catch(() => ({}))) as { error?: string; detail?: string };
  throw new DubError(res.status === 402 ? "quota" : res.status === 429 ? "busy" : (why.error ?? "unavailable"), why.detail);
}

const json = async <T>(body: object, signal: AbortSignal) => (await post("/api/dub", JSON.stringify(body), { "content-type": "application/json" }, signal)).json() as Promise<T>;

async function upload(job: DubJob, blob: Blob, signal: AbortSignal, note: (text: string) => void) {
  const type = blob.type.startsWith("video/mp4") ? "video/mp4" : "video/webm";
  if (job.direct) {
    // Straight to storage when the browser is allowed to; otherwise through our relay.
    try {
      const res = await fetch(job.direct, { method: "PUT", body: blob, headers: { "x-ms-blob-type": "BlockBlob", "content-type": type }, signal });
      if (res.ok) return;
    } catch {
      signal.throwIfAborted();
    }
  }
  const count = Math.ceil(blob.size / UPLOAD_CHUNK);
  for (let i = 0; i < count; i++) {
    note(count > 1 ? `Part ${i + 1} of ${count}` : "");
    await post("/api/dub/upload", blob.slice(i * UPLOAD_CHUNK, (i + 1) * UPLOAD_CHUNK), { "content-type": "application/octet-stream", "x-rm-upload": job.upload, "x-rm-index": String(i), "x-rm-count": String(count), "x-rm-type": type }, signal);
  }
}

const POLL_MS = 5000;
const GIVE_UP_MS = 12 * 60_000;

export async function dubReel(reel: Reel, opts: Parameters<typeof runDub>[1], signal: AbortSignal): Promise<Dubbed> {
  try {
    return await runDub(reel, opts, signal);
  } catch (e) {
    // A job that no longer exists, or belongs to another key, is forgotten so Retry starts afresh.
    if (e instanceof DubError && (e.code === "gone" || e.code === "not-yours")) opts.keep(null);
    throw e;
  }
}

async function runDub(
  reel: Reel,
  opts: { source: Lang; target: Lang; name: string; job: DubJob | null; keep: (job: DubJob | null) => void; onStep: (s: DubStep) => void },
  signal: AbortSignal,
): Promise<Dubbed> {
  const { source, target, name, keep, onStep } = opts;
  let job = opts.job;
  onStep({ step: 2, note: "" });
  if (!job) {
    const made = await json<Omit<DubJob, "stage">>({ action: "create", seconds: reel.seconds, source, target, speakers: reel.speakers, name }, signal);
    job = { ...made, stage: "created" };
    keep(job);
  }
  if (job.stage === "created") {
    await upload(job, reel.blob, signal, (note) => onStep({ step: 2, note }));
    job = { ...job, stage: "uploaded" };
    keep(job);
  }
  const ref = { jobId: job.jobId, token: job.token };
  if (job.stage === "uploaded") {
    await json({ action: "start", ...ref }, signal);
    job = { ...job, stage: "started" };
    keep(job);
  }
  onStep({ step: 3, note: "Waiting in the queue" });
  const until = Date.now() + GIVE_UP_MS;
  let misses = 0;
  let waiting = 0;
  let srt = false;
  for (;;) {
    await delay(POLL_MS, signal);
    try {
      const s = await json<{ state: string; progress: number; step: string; message: string; srt: boolean }>({ action: "status", ...ref, target, nudge: waiting === 4 }, signal);
      misses = 0;
      if (s.state === "ready") {
        srt = s.srt;
        break;
      }
      if (s.state === "failed") {
        keep(null); // this job is finished for good: a retry starts a new one
        throw new DubError("failed", s.message);
      }
      if (s.state === "completed" || s.state === "partial_failure") waiting++;
      onStep({ step: 3, note: [s.step, s.progress ? `${Math.round(s.progress)}%` : ""].filter(Boolean).join(" · ") });
    } catch (e) {
      signal.throwIfAborted();
      const passing = e instanceof DubError && ["network", "busy", "unavailable"].includes(e.code);
      if (!passing || ++misses >= 5) throw e;
    }
    if (Date.now() > until) throw new DubError("timeout");
  }
  onStep({ step: 4, note: "Fetching your reel" });
  const file = (type: "video" | "srt") => post("/api/dub/file", JSON.stringify({ ...ref, target, type }), { "content-type": "application/json" }, signal, 90_000);
  let video: Blob;
  try {
    video = new Blob([await (await file("video")).blob()], { type: "video/mp4" });
  } catch (e) {
    if (e instanceof DubError || signal.aborted) throw e;
    throw new DubError("network");
  }
  // Subtitles are a bonus: their absence never costs the video.
  const subtitles = srt ? await file("srt").then((r) => r.text()).catch(() => null) : null;
  return { video, srt: subtitles };
}

export const toVttText = (srt: string) => `WEBVTT\n\n${srt.replace(/\r/g, "").replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2")}`;
