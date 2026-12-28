import type { z } from "zod";
import { getApiKey } from "./storage/apiKey";
import { getSessionSecret } from "./storage/session";

/** Small client calls only. Every response is checked before it is used. */
export type ApiErrorKind = "busy" | "quota" | "bad-request" | "unavailable" | "network" | "bad-response" | "aborted" | "lost" | "need-key";

export class ApiError extends Error {
  constructor(
    public kind: ApiErrorKind,
    public path: string,
    /** For "bad-request": the field the server rejected, so a lost story can be told from a bad input. */
    public detail = "",
  ) {
    super(`${path}: ${kind}${detail ? ` (${detail})` : ""}`);
  }
}

export interface CallOptions {
  signal: AbortSignal;
  /** Called while waiting for a busy server, so the UI can count down. */
  onBusy?: (seconds: number) => void;
  timeoutMs?: number;
}

const MAX_BUSY_RETRIES = 3;

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new ApiError("aborted", "wait"));
    const stop = () => {
      clearTimeout(id);
      reject(new ApiError("aborted", "wait"));
    };
    const id = setTimeout(() => {
      signal.removeEventListener("abort", stop);
      resolve();
    }, ms);
    signal.addEventListener("abort", stop, { once: true });
  });
}
export const delay = wait;

/** Gives up quietly after `ms`, so one stuck download can never freeze a story. */
export function within<T>(job: Promise<T>, ms: number, otherwise: T): Promise<T> {
  let id: ReturnType<typeof setTimeout>;
  const limit = new Promise<T>((resolve) => {
    id = setTimeout(() => resolve(otherwise), ms);
  });
  return Promise.race([job, limit]).finally(() => clearTimeout(id));
}

/**
 * Servers without a database hand each story's state back, encrypted, for the
 * browser to return with the next request. Held in memory only.
 */
const sessions = new Map<string, Record<string, string>>();

function attachSession(body: Record<string, unknown> | FormData): void {
  const id = body instanceof FormData ? body.get("storyId") : body.storyId;
  const held = typeof id === "string" ? sessions.get(id) : undefined;
  if (!held) return;
  const sealed = { [id as string]: held };
  if (body instanceof FormData) body.set("sealed", JSON.stringify(sealed));
  else body.sealed = sealed;
}

function keepSession(json: unknown): void {
  const sealed = (json as { sealed?: Record<string, Record<string, string>> } | null)?.sealed;
  if (!sealed) return;
  for (const [id, fields] of Object.entries(sealed)) sessions.set(id, { ...sessions.get(id), ...fields });
  // Only the latest few stories are ever continued.
  for (const id of [...sessions.keys()].slice(0, -5)) sessions.delete(id);
}

/** A saved story keeps its sealed state, so it can grow new branches later. */
export const sessionOf = (storyId: string): Record<string, string> | undefined => sessions.get(storyId);
export function restoreSession(storyId: string, fields: Record<string, string>): void {
  sessions.set(storyId, { ...fields, ...sessions.get(storyId) });
}

let rehearsal = "";
/** ?fixture= and ?sim= (see README). Kept for the visit, because page changes drop the query. */
function devQuery(): string {
  if (typeof window === "undefined") return "";
  const q = new URLSearchParams(window.location.search);
  const keep = new URLSearchParams();
  for (const k of ["fixture", "sim"]) {
    const v = q.get(k);
    if (v) keep.set(k, v);
  }
  if (keep.size) rehearsal = `?${keep}`;
  return rehearsal;
}

/** `/api/tts?live=1` keeps its own query; a rehearsal is appended to it. */
const withQuery = (path: string, extra: string) => (!extra ? path : `${path}${path.includes("?") ? "&" : "?"}${extra.slice(1)}`);

export async function call<T extends z.ZodType>(
  path: string,
  body: Record<string, unknown> | FormData,
  schema: T,
  { signal, onBusy, timeoutMs = 20_000 }: CallOptions,
): Promise<z.infer<T>> {
  let busy = 0;
  let smaller = false;
  for (let attempt = 0; ; attempt++) {
    const timer = new AbortController();
    const relay = () => timer.abort();
    if (signal.aborted) throw new ApiError("aborted", path);
    signal.addEventListener("abort", relay, { once: true });
    const timeout = setTimeout(relay, timeoutMs);
    let res: Response;
    let text: string;
    try {
      const isForm = body instanceof FormData;
      attachSession(body);
      const payload = isForm ? body : JSON.stringify(smaller ? { ...body, smaller: true } : body);
      if (isForm && smaller) body.set("smaller", "true");
      res = await fetch(`/api/${withQuery(path, devQuery())}`, {
        method: "POST",
        body: payload,
        headers: {
          ...(isForm ? {} : { "content-type": "application/json" }),
          "x-attempt": String(attempt),
          // The story's carried state is sealed under this, not under the Sarvam key,
          // so changing or removing the key never loses a story in progress.
          ...(getSessionSecret() ? { "x-rm-session": getSessionSecret() } : {}),
          ...(getApiKey() ? { "x-sarvam-key": getApiKey() } : {}),
        },
        signal: timer.signal,
        cache: "no-store",
      });
      text = await res.text();
    } catch {
      throw new ApiError(signal.aborted ? "aborted" : "network", path);
    } finally {
      clearTimeout(timeout);
      signal.removeEventListener("abort", relay);
    }

    if (res.status === 429) {
      if (busy >= MAX_BUSY_RETRIES) throw new ApiError("busy", path);
      const asked = Number(res.headers.get("retry-after"));
      const seconds = Math.min(60, Math.max(Number.isFinite(asked) ? asked : 0, 2 ** busy));
      busy++;
      onBusy?.(seconds);
      await wait(seconds * 1000, signal);
      continue;
    }
    if (res.status === 402) throw new ApiError("quota", path);
    if (res.status === 403) {
      const missingKey = /"needKey"\s*:\s*true/.test(text);
      if (typeof window !== "undefined") window.dispatchEvent(new Event(missingKey ? "rm:need-key" : "rm:bad-key"));
      throw new ApiError(missingKey ? "need-key" : "unavailable", path, missingKey ? "key needed" : "key rejected");
    }
    // The story being continued no longer exists on the server: sealed under
    // another secret, or the page is from before a deploy. Recoverable by starting it again.
    if (res.status === 410) throw new ApiError("lost", path);
    if (res.status === 422 || res.status === 400) {
      let field = "unknown";
      try {
        field = String((JSON.parse(text) as { field?: unknown }).field ?? "unknown");
      } catch {
        // the body was not JSON
      }
      console.warn(`[rangmanch] ${path} rejected the field "${field}"`);
      throw new ApiError("bad-request", path, field);
    }
    if (res.status >= 500) {
      if (smaller) throw new ApiError("unavailable", path);
      smaller = true;
      continue;
    }
    if (!res.ok) throw new ApiError("unavailable", path, String(res.status));

    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      throw new ApiError("bad-response", path, "not JSON");
    }
    keepSession(json);
    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      const where = parsed.error.issues[0]?.path.join(".") ?? "";
      console.warn(`[rangmanch] ${path} returned an unexpected shape at "${where}"`);
      throw new ApiError("bad-response", path, where);
    }
    return parsed.data;
  }
}
