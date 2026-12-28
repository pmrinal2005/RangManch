/**
 * The only place that talks to Sarvam. Keys stay on the server side of every
 * call: either SARVAM_API_KEY, or the visitor's own key sent per request in
 * x-sarvam-key. Neither is ever stored or logged.
 * Parameters follow docs.sarvam.ai (read December 2026).
 */
/** Overridable so the pipeline can be tested against a local stand-in. */
const BASE = process.env.SARVAM_BASE_URL || "https://api.sarvam.ai";

export const STORY_MODEL = process.env.STORY_MODEL || "sarvam-105b-conversations";
/** Bake-off winner with the two-example prompt: 8 of 10 recognised (docs/PHASE_REPORT.md). */
export const DRAW_MODEL = process.env.DRAW_MODEL || "deepseekv4.1-flash-1214";
export const TTS_MODEL = "bulbul:v4-flash";

export interface Key {
  value: string;
  /** True when the visitor brought it: their credits, so our daily caps do not apply. */
  own: boolean;
}

export function keyFrom(req: Request): Key | null {
  const own = req.headers.get("x-sarvam-key")?.trim();
  if (own && /^[\w.\-]{10,200}$/.test(own)) return { value: own, own: true };
  const env = process.env.SARVAM_API_KEY?.trim();
  return env ? { value: env, own: false } : null;
}

export class SarvamError extends Error {
  constructor(
    public status: number,
    public detail = "",
    public retryAfter = 0,
  ) {
    super(`sarvam ${status} ${detail}`);
  }
}

/* At most eight calls in flight per server instance, so a voice line is not stuck behind drawings. 429 is retried. */
const MAX_PARALLEL = 8;
let active = 0;
const queue: (() => void)[] = [];
async function slot<T>(job: () => Promise<T>): Promise<T> {
  if (active >= MAX_PARALLEL) await new Promise<void>((r) => queue.push(r));
  else active++;
  try {
    return await job();
  } finally {
    const next = queue.shift();
    if (next) next();
    else active--;
  }
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function sfetch(
  key: Key,
  path: string,
  init: { method?: string; json?: unknown; form?: () => FormData; timeoutMs?: number; smaller?: () => unknown; once?: boolean } = {},
): Promise<unknown> {
  let json = init.json;
  for (let attempt = 0; ; attempt++) {
    // null means the connection dropped or timed out; that is retried below,
    // outside the slot, so the concurrency limit keeps its bookkeeping.
    const res = await slot(async () => {
      try {
        return await fetch(BASE + path, {
          method: init.method ?? "POST",
          headers: { "api-subscription-key": key.value, ...(json !== undefined ? { "content-type": "application/json" } : {}) },
          body: init.form ? init.form() : json !== undefined ? JSON.stringify(json) : undefined,
          signal: AbortSignal.timeout(init.timeoutMs ?? 30_000),
          cache: "no-store",
          redirect: "error",
        });
      } catch {
        return null;
      }
    });
    if (!res) {
      // One dropped connection or a slow cold start must not end a story.
      // `once` is for calls that create something billable: a blind resend could make two.
      if (attempt < 1 && !init.once) {
        await pause(600);
        if (init.smaller) json = init.smaller();
        continue;
      }
      throw new SarvamError(504, "network or timeout");
    }
    if (res.ok) return res.status === 204 ? null : res.json();

    const body = (await res.json().catch(() => ({}))) as { error?: { message?: string; code?: string; param?: string; failure_reasons?: string[] }; code?: string; message?: string };
    // Content Studio dubbing puts code and message at the top level.
    const detail = [body.error?.code ?? body.code, body.error?.param, body.error?.failure_reasons?.join("; ") ?? body.error?.message ?? body.message].filter(Boolean).join(" | ").slice(0, 300);
    const retryAfter = Number(res.headers.get("retry-after")) || 0;
    if (res.status === 429 && attempt < 2 && retryAfter <= 8) {
      await pause(Math.max(retryAfter, 2 ** attempt) * 1000);
      continue;
    }
    if (res.status === 503 && attempt < 1 && !init.once) {
      if (init.smaller) json = init.smaller();
      await pause(800);
      continue;
    }
    // 422 and 400 are logged with the offending field and never retried unchanged.
    console.warn(`[sarvam] ${path} -> ${res.status} ${detail}`);
    throw new SarvamError(res.status, detail, retryAfter);
  }
}

/* ---------- chat ---------- */

export function reasoningFor(model: string): Record<string, unknown> {
  if (model === "sarvam-105b-conversations" || model === "gemma4") return {}; // never send it
  if (model.startsWith("glm")) return { reasoning_effort: "low" };
  return { reasoning_effort: "none" };
}

export class Truncated extends Error {}

export async function chatJson(
  key: Key,
  opts: {
    model: string;
    system: string;
    user: string;
    schema: Record<string, unknown>;
    name: string;
    maxTokens: number;
    temperature?: number;
    /**
     * "object" asks for plain JSON with the schema written into the prompt. Under
     * a strict json_schema, sarvam-105b-conversations often loops on whitespace
     * until max_tokens (measured: 1 spine in 12 finished). The caller validates.
     */
    format?: "strict" | "object";
  },
): Promise<unknown> {
  const loose = opts.format === "object";
  const system = loose
    ? `${opts.system}\n\nOUTPUT: one minified JSON object on a single line, with no line breaks or indentation. It must match this JSON Schema exactly:\n${JSON.stringify(opts.schema)}`
    : opts.system;
  const body = {
    model: opts.model,
    messages: [
      { role: "system", content: system },
      { role: "user", content: opts.user },
    ],
    max_tokens: opts.model.startsWith("glm") ? 8000 : opts.maxTokens,
    temperature: opts.temperature ?? 0.4,
    response_format: loose ? { type: "json_object" } : { type: "json_schema", json_schema: { name: opts.name, strict: true, schema: opts.schema } },
    ...reasoningFor(opts.model),
  };
  const res = (await sfetch(key, "/v2/chat/completions", { json: body, timeoutMs: 45_000 })) as {
    choices?: { finish_reason?: string; message?: { content?: string | null } }[];
  };
  const choice = res.choices?.[0];
  if (!choice || choice.finish_reason === "length") throw new Truncated("truncated");
  const text = (choice.message?.content ?? "").replace(/^\s*```(?:json)?|```\s*$/g, "");
  return JSON.parse(text);
}

/* ---------- decisions ---------- */

export interface Decision {
  noul?: number;
  choice?: string;
  probabilities?: Record<string, number>;
}
export async function decide(
  key: Key,
  model: "sarvam-prism" | "clef",
  state: unknown,
  questions: Record<string, { type: "noul" | "choice"; instructions: string; criteria?: Record<string, string> }>,
  images?: string[],
): Promise<Record<string, Decision>> {
  const res = (await sfetch(key, "/v2/systemone", { json: { model, state, questions, ...(images ? { images } : {}) }, timeoutMs: 15_000 })) as {
    answers?: Record<string, Decision>;
  };
  if (!res.answers) throw new SarvamError(502, "no answers");
  return res.answers;
}

/* ---------- speech ---------- */

const BCP: Record<string, string> = { or: "od-IN" };
export const bcp47 = (lang: string) => BCP[lang] ?? `${lang}-IN`;

export async function speak(key: Key, text: string, lang: string, speaker: string, style: { pace?: number; pitch?: number } = {}): Promise<string> {
  const res = (await sfetch(key, "/text-to-speech", {
    json: { text, language_code: bcp47(lang), model: TTS_MODEL, speaker, output_audio_codec: "mp3", speech_sample_rate: 24000, ...style },
    timeoutMs: 20_000,
  })) as { audios?: string[] };
  if (!res.audios?.[0]) throw new SarvamError(502, "no audio");
  return res.audios[0];
}

/** "audio/webm;codecs=opus" must be uploaded as "audio/webm". */
export async function cleanAudio(blob: Blob): Promise<{ file: Blob; name: string }> {
  const type = blob.type.split(";")[0].trim() || "audio/webm";
  const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : type.includes("wav") ? "wav" : "webm";
  return { file: new Blob([await blob.arrayBuffer()], { type }), name: `clip.${ext}` };
}

export async function dictate(key: Key, audio: Blob): Promise<{ text: string; language: string | null }> {
  const { file, name } = await cleanAudio(audio);
  const res = (await sfetch(key, "/v2/dictate", {
    form: () => {
      const f = new FormData();
      f.set("file", file, name);
      return f;
    },
    timeoutMs: 20_000,
  })) as { text?: string; transcript?: string; degraded?: string | null; language_code?: string | null };
  // When the finishing step did not run, the raw transcript is what we have.
  const text = (res.degraded ? res.transcript : res.text) || res.transcript || "";
  return { text: text.trim(), language: res.language_code ?? null };
}

/** Trimmed, at most 64 characters each, no repeats (ignoring case), at most 50. */
export function cleanKeyterms(terms: string[]): string[] {
  const seen = new Map<string, string>();
  for (const t of terms) {
    const term = t.trim().slice(0, 64).trim();
    if (term && !seen.has(term.toLowerCase())) seen.set(term.toLowerCase(), term);
  }
  return [...seen.values()].slice(0, 50);
}

export async function transcribeToEnglish(key: Key, audio: Blob, keyterms: string[]): Promise<string> {
  const { file, name } = await cleanAudio(audio);
  const terms = cleanKeyterms(keyterms);
  const res = (await sfetch(key, "/speech-to-text", {
    form: () => {
      const f = new FormData();
      f.set("file", file, name);
      f.set("model", "saaras:v4");
      f.set("mode", "translate");
      if (terms.length) f.set("keyterms", JSON.stringify(terms));
      return f;
    },
    timeoutMs: 20_000,
  })) as { transcript?: string };
  return (res.transcript ?? "").trim();
}

/** The words as spoken, in the speaker's own language and script (mixed phrasing is kept). */
export async function transcribe(key: Key, audio: Blob, lang: string, keyterms: string[] = []): Promise<string> {
  const { file, name } = await cleanAudio(audio);
  const terms = cleanKeyterms(keyterms);
  const res = (await sfetch(key, "/speech-to-text", {
    form: () => {
      const f = new FormData();
      f.set("file", file, name);
      f.set("model", "saaras:v4");
      f.set("mode", "transcribe");
      f.set("language_code", bcp47(lang));
      if (terms.length) f.set("keyterms", JSON.stringify(terms));
      return f;
    },
    timeoutMs: 20_000,
  })) as { transcript?: string };
  return (res.transcript ?? "").trim();
}

export async function translate(key: Key, input: string, from: string, to: string, model: "sarvam-translate:v1" | "mayura:v1" = "sarvam-translate:v1"): Promise<string> {
  const res = (await sfetch(key, "/translate", {
    json: { input: input.slice(0, model === "mayura:v1" ? 1000 : 2000), source_language_code: bcp47(from), target_language_code: bcp47(to), model },
  })) as { translated_text?: string };
  if (!res.translated_text) throw new SarvamError(502, "no translation");
  return res.translated_text;
}
