import { cookies } from "next/headers";
import type { Quota } from "@/lib/contracts";
import { isFixtureId, type FixtureId } from "@/fixtures/stories";

/**
 * Stand-ins for the real server routes. They answer with sample stories and
 * never pretend to understand speech or pages. Replace a route file with the
 * real one and the client will not notice: the contracts stay the same.
 *
 * ?fixture=peacock forces one story and skips the daily limit.
 * ?sim=429 (and others, see README) rehearses a failure.
 */
export const DAILY_STORIES = 3;
const COOKIE = "rm_day";

export interface MockContext {
  fixture: FixtureId | null;
  sims: Set<string>;
  attempt: number;
}

export function context(req: Request): MockContext {
  const q = new URL(req.url).searchParams;
  const fixture = q.get("fixture");
  return {
    fixture: isFixtureId(fixture) ? fixture : null,
    sims: new Set((q.get("sim") ?? "").split(",").filter(Boolean)),
    attempt: Number(req.headers.get("x-attempt") ?? 0) || 0,
  };
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const reject = (status: number, field?: string, headers?: HeadersInit) =>
  Response.json(field ? { field } : { error: true }, { status, headers });

const today = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10); // India time

export async function readQuota(): Promise<Quota> {
  const [day, used] = ((await cookies()).get(COOKIE)?.value ?? "").split("_");
  const n = day === today() ? Math.max(0, parseInt(used, 10) || 0) : 0;
  return { left: Math.max(0, DAILY_STORIES - n), total: DAILY_STORIES };
}

export async function spendStory(): Promise<Quota> {
  const before = await readQuota();
  const left = Math.max(0, before.left - 1);
  (await cookies()).set(COOKIE, `${today()}_${DAILY_STORIES - left}`, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 86_400 });
  return { left, total: DAILY_STORIES };
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}
export async function readForm(req: Request): Promise<FormData | null> {
  try {
    return await req.formData();
  } catch {
    return null;
  }
}
