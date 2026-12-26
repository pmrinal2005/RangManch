/**
 * Every API route goes through here: live with a key, otherwise the original
 * sample behaviour (also used by ?fixture= and ?sim= rehearsals).
 */
import { isFixtureId } from "@/fixtures/stories";
import { keyFrom, SarvamError, type Key } from "./sarvam";
import { QuotaExhausted } from "./store";

export class Invalid extends Error {
  constructor(public field: string) {
    super(`invalid ${field}`);
  }
}

export function failure(e: unknown): Response {
  if (e instanceof QuotaExhausted) return Response.json({ error: "quota" }, { status: 402 });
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

async function storyIdOf(req: Request): Promise<unknown> {
  try {
    const copy = req.clone();
    if (copy.headers.get("content-type")?.includes("json")) return ((await copy.json()) as { storyId?: unknown }).storyId;
    return (await copy.formData()).get("storyId");
  } catch {
    return null;
  }
}

export async function route(req: Request, sample: (req: Request) => Promise<Response>, live: (req: Request, key: Key) => Promise<Response>): Promise<Response> {
  // On Vercel, memory is not shared between instances: without a database a story
  // would be lost mid-way and the daily caps would not hold. Play samples instead.
  const noStore = Boolean(process.env.VERCEL) && !process.env.DATABASE_URL;
  if (noStore && keyFrom(req)) console.warn("[rangmanch] DATABASE_URL is not set, so live stories are off.");
  const key = noStore ? null : keyFrom(req);
  const q = new URL(req.url).searchParams;
  if (!key || q.has("fixture") || q.has("sim") || isFixtureId(await storyIdOf(req))) return sample(req);
  try {
    return await live(req, key);
  } catch (e) {
    return failure(e);
  }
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
