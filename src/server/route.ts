/**
 * Every API route goes through here: live with a key, otherwise the original
 * sample behaviour (also used by ?fixture= and ?sim= rehearsals).
 */
import { isFixtureId } from "@/fixtures/stories";
import { keyFrom, SarvamError, type Key } from "./sarvam";
import { carrying, hasDatabase, QuotaExhausted, SessionLost, type Sealed } from "./store";

export class Invalid extends Error {
  constructor(public field: string) {
    super(`invalid ${field}`);
  }
}

export function failure(e: unknown): Response {
  if (e instanceof QuotaExhausted) return Response.json({ error: "quota" }, { status: 402 });
  // The story was carried here but cannot be read (another secret, or tampered
  // with). It is gone on this server, so say that instead of "invalid field".
  if (e instanceof SessionLost) return Response.json({ lost: true }, { status: 410 });
  if (e instanceof Invalid) return Response.json({ field: e.field }, { status: 422 });
  if (e instanceof SarvamError) {
    if (e.status === 429) return Response.json({ error: "busy" }, { status: 429, headers: { "Retry-After": String(e.retryAfter || 3) } });
    if (e.status === 402) return Response.json({ error: "quota" }, { status: 402 });
    if (e.status === 401 || e.status === 403) return Response.json({ badKey: true }, { status: 403 });
    if (e.status === 400 || e.status === 422) return Response.json({ field: "upstream" }, { status: 422 });
  }
  console.error("[rangmanch]", e instanceof Error ? e.message : e);
  return Response.json({ error: "unavailable" }, { status: 503 });
}

/** The story being continued, and the sealed session the browser holds for it. */
async function peek(req: Request): Promise<{ storyId: unknown; sealed: Sealed }> {
  try {
    const copy = req.clone();
    let storyId: unknown;
    let sealed: unknown;
    if (copy.headers.get("content-type")?.includes("json")) {
      ({ storyId, sealed } = (await copy.json()) as { storyId?: unknown; sealed?: unknown });
    } else {
      const form = await copy.formData();
      storyId = form.get("storyId");
      const raw = form.get("sealed");
      sealed = typeof raw === "string" ? JSON.parse(raw) : undefined;
    }
    return { storyId, sealed: sealed && typeof sealed === "object" ? (sealed as Sealed) : {} };
  } catch {
    return { storyId: null, sealed: {} };
  }
}

/**
 * The secret the browser's carried session is sealed under. It belongs to the
 * browser, never to the Sarvam key: a visitor may change, remove and re-add
 * their key while a story is still playing, and the story must survive it.
 * (Tying it to the key used to turn every one of those into 422 storyId.)
 */
function sessionSecret(req: Request, key: Key): string {
  const own = req.headers.get("x-rm-session")?.trim();
  if (own && /^[0-9a-f]{32,128}$/.test(own)) return `browser:${own}`;
  // Older tabs that send no browser secret, and a configured secret, still work.
  return process.env.SESSION_SECRET || process.env.SARVAM_API_KEY || key.value;
}

async function withCarried(req: Request, key: Key, sealed: Sealed, live: (req: Request, key: Key) => Promise<Response>): Promise<Response> {
  const run = async () => {
    try {
      return await live(req, key);
    } catch (e) {
      return failure(e);
    }
  };
  try {
    if (await hasDatabase()) return await run();
    const { value: res, outgoing } = await carrying(sessionSecret(req, key), sealed, run);
    if (!res.ok || !Object.keys(outgoing).length) return res;
    return Response.json({ ...((await res.json()) as object), sealed: outgoing }, { status: res.status });
  } catch (e) {
    return failure(e);
  }
}

/**
 * `creates: true` is for the two routes that start a story (brief, extract). They
 * never continue one, so their body is not read twice just to look for a story id.
 */
export async function route(
  req: Request,
  sample: (req: Request) => Promise<Response>,
  live: (req: Request, key: Key) => Promise<Response>,
  opts: { creates?: boolean } = {},
): Promise<Response> {
  // Samples are only for visitors with no key at all, and for ?fixture=/?sim= rehearsals.
  // A missing database never turns a typed story into a sample.
  const key = keyFrom(req);
  const q = new URL(req.url).searchParams;
  if (q.has("fixture") || q.has("sim")) return sample(req);
  if (opts.creates) {
    if (!key) return sample(req);
    return withCarried(req, key, {}, live);
  }
  const { storyId, sealed } = await peek(req);
  const fixture = isFixtureId(storyId);
  const continuing = typeof storyId === "string" && storyId.length > 0 && !fixture;
  if (!key) {
    // A story already in progress needs its key back. The stand-in cannot know
    // that story (it answered 422 storyId, which the page showed as "got stuck"),
    // so ask for the key instead.
    if (continuing) return Response.json({ needKey: true }, { status: 403 });
    return sample(req);
  }
  if (fixture) return sample(req);
  return withCarried(req, key, sealed, live);
}

export async function jsonBody<T>(req: Request, schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false; error: { issues: { path: PropertyKey[] }[] } } }): Promise<T> {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new Invalid(String(parsed.error.issues[0]?.path.join(".") || "body"));
  return parsed.data;
}

export async function formBody(req: Request): Promise<FormData> {
  try {
    return await req.formData();
  } catch {
    throw new Invalid("body");
  }
}
