/**
 * Shared plumbing for the two Content Studio features: cloned voices and dubbing.
 * Both use the same single key as everything else (server or visitor's own).
 */
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { failure } from "./route";
import { keyFrom, SarvamError, type Key } from "./sarvam";

/**
 * With the shared server key every visitor's voices and jobs live in one Sarvam
 * workspace, so an id alone must not be enough: the browser that made it also
 * holds a signature. With the visitor's own key the workspace is theirs.
 */
const secretFor = (key: Key) => (key.own ? key.value : process.env.SESSION_SECRET || key.value);

export const sign = (key: Key, subject: string) => createHmac("sha256", secretFor(key)).update(`rm-studio|${subject}`).digest("hex").slice(0, 40);

export function owns(key: Key, subject: string, token: unknown): boolean {
  if (key.own) return true;
  if (typeof token !== "string") return false;
  const a = Buffer.from(sign(key, subject));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

const sealKey = (key: Key) => createHash("sha256").update(`rm-seal|${secretFor(key)}`).digest();

export function seal(key: Key, value: unknown): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", sealKey(key), iv);
  const data = Buffer.concat([c.update(JSON.stringify(value)), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString("base64url");
}

export function unseal<T>(key: Key, blob: string): T | null {
  try {
    const raw = Buffer.from(blob, "base64url");
    const d = createDecipheriv("aes-256-gcm", sealKey(key), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString()) as T;
  } catch {
    return null;
  }
}

export const reply = (status: number, body: Record<string, unknown>) => Response.json(body, { status });

/** Runs a studio request with a key, mapping failures to messages the page can act on. */
export async function withKey(req: Request, run: (key: Key) => Promise<Response>): Promise<Response> {
  const key = keyFrom(req);
  if (!key) return reply(403, { error: "need-key" });
  try {
    return await run(key);
  } catch (e) {
    if (e instanceof SarvamError) {
      if (/TIER_LIMIT/i.test(e.detail)) return reply(409, { error: "slots" });
      if (e.status === 403) return reply(403, { error: "no-access" });
      if (e.status === 404) return reply(404, { error: "gone" });
      if (e.status === 400 || e.status === 422) {
        console.warn("[rangmanch] studio rejected:", e.detail);
        return reply(422, { error: "rejected", detail: e.detail.slice(0, 200) });
      }
      if (e.status === 401) return reply(403, { error: "bad-key" });
    }
    return failure(e);
  }
}
