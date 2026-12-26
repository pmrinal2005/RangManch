/**
 * Sessions, response cache and daily quota. Postgres (Supabase works: use its
 * connection string as DATABASE_URL) through Drizzle. Without DATABASE_URL it
 * falls back to memory, which is only good for a single local process.
 */
import { createHash, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";

export const DAILY_STORIES = 3;
/** Raise it only for a planned gate run; visitors share this cap. */
export const DAILY_CREDITS = Number(process.env.DAILY_CREDIT_CAP) || 60;

type Db = (typeof import("@/db"))["db"];
let ready: Promise<Db | null> | null = null;

const DDL = [
  `create table if not exists rm_sessions (id text primary key, data jsonb not null, created_at timestamptz not null default now())`,
  `create table if not exists rm_cache (hash text primary key, kind text not null, value jsonb not null, approved boolean not null default false, created_at timestamptz not null default now())`,
  `create table if not exists rm_usage (day text not null, scope text not null, stories integer not null default 0, credits double precision not null default 0, primary key (day, scope))`,
  // Supabase serves public tables over its REST API. The app connects as the
  // owner, which row level security does not restrict; everyone else gets nothing.
  `alter table rm_sessions enable row level security`,
  `alter table rm_cache enable row level security`,
  `alter table rm_usage enable row level security`,
];

/** Creates the tables on first use, so a fresh Supabase project needs no manual step. */
function database(): Promise<Db | null> {
  if (!process.env.DATABASE_URL) return Promise.resolve(null);
  ready ??= (async () => {
    const { db } = await import("@/db");
    for (const q of DDL) await db.execute(sql.raw(q));
    return db;
  })().catch((e) => {
    ready = null;
    throw e;
  });
  return ready;
}

const mem = {
  sessions: new Map<string, Record<string, unknown>>(),
  cache: new Map<string, unknown>(),
  usage: new Map<string, number>(),
};

/* ---------- sessions ---------- */

export const newStoryId = () => `rm-${randomUUID().slice(0, 18)}`;

export async function createSession(id: string, data: object): Promise<void> {
  const db = await database();
  if (!db) return void mem.sessions.set(id, structuredClone(data) as Record<string, unknown>);
  await db.execute(sql`insert into rm_sessions (id, data) values (${id}, ${JSON.stringify(data)}::jsonb) on conflict (id) do update set data = excluded.data`);
}

export async function getSession<T>(id: string): Promise<T | null> {
  const db = await database();
  if (!db) return (structuredClone(mem.sessions.get(id)) as T) ?? null;
  const res = await db.execute(sql`select data from rm_sessions where id = ${id}`);
  return (res.rows[0]?.data as T) ?? null;
}

/** Merges top-level keys, so parallel requests do not overwrite each other. */
export async function patchSession(id: string, patch: object): Promise<void> {
  const db = await database();
  if (!db) return void mem.sessions.set(id, { ...mem.sessions.get(id), ...structuredClone(patch) });
  await db.execute(sql`update rm_sessions set data = data || ${JSON.stringify(patch)}::jsonb where id = ${id}`);
}

/* ---------- cache ---------- */

/** sha256 over model, prompt version, parameters and input. */
export function hashOf(model: string, version: string, params: unknown, input: unknown): string {
  return createHash("sha256").update(JSON.stringify([model, version, params, input])).digest("hex");
}

export async function cacheGet<T>(hash: string): Promise<T | null> {
  const db = await database();
  if (!db) return (mem.cache.get(hash) as T) ?? null;
  const res = await db.execute(sql`select value from rm_cache where hash = ${hash}`);
  return (res.rows[0]?.value as T) ?? null;
}

/** Shared entries start unapproved. A person flips `approved`; approved rows are never overwritten. */
export async function cachePut(hash: string, kind: string, value: unknown): Promise<void> {
  const db = await database();
  if (!db) {
    if (mem.cache.size > 500) mem.cache.clear();
    return void mem.cache.set(hash, value);
  }
  await db.execute(
    sql`insert into rm_cache (hash, kind, value) values (${hash}, ${kind}, ${JSON.stringify(value)}::jsonb)
        on conflict (hash) do update set value = excluded.value where rm_cache.approved = false`,
  );
}

/* ---------- quota ---------- */

export class QuotaExhausted extends Error {}

const today = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10); // India time

/** The address is hashed: the table holds no raw IPs. */
export function ipScope(req: Request): string {
  const ip = req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  return `ip:${createHash("sha256").update(ip).digest("hex").slice(0, 24)}`;
}

/** One statement, so two requests can never both take the last slot. */
async function take(scope: string, column: "stories" | "credits", amount: number, limit: number): Promise<boolean> {
  const day = today();
  const db = await database();
  if (!db) {
    const k = `${day}|${scope}|${column}`;
    const next = (mem.usage.get(k) ?? 0) + amount;
    if (next > limit) return false;
    mem.usage.set(k, next);
    return true;
  }
  const col = sql.raw(column);
  const res = await db.execute(
    sql`insert into rm_usage (day, scope, ${col}) values (${day}, ${scope}, ${amount})
        on conflict (day, scope) do update set ${col} = rm_usage.${col} + ${amount}
        where rm_usage.${col} + ${amount} <= ${limit}
        returning 1`,
  );
  return res.rows.length > 0;
}

export async function reserveCredits(own: boolean, credits: number): Promise<void> {
  if (own) return;
  if (!(await take("global", "credits", credits, DAILY_CREDITS))) throw new QuotaExhausted();
}

export async function reserveStory(req: Request, own: boolean): Promise<number> {
  if (own) return DAILY_STORIES;
  if (!(await take(ipScope(req), "stories", 1, DAILY_STORIES))) throw new QuotaExhausted();
  return storiesLeft(req);
}

export async function storiesLeft(req: Request): Promise<number> {
  const day = today();
  const scope = ipScope(req);
  const db = await database();
  let used: number;
  let credits: number;
  if (!db) {
    used = mem.usage.get(`${day}|${scope}|stories`) ?? 0;
    credits = mem.usage.get(`${day}|global|credits`) ?? 0;
  } else {
    const res = await db.execute(sql`select scope, stories, credits from rm_usage where day = ${day} and scope in (${scope}, 'global')`);
    const rows = res.rows as { scope: string; stories: number; credits: number }[];
    used = rows.find((r) => r.scope === scope)?.stories ?? 0;
    credits = rows.find((r) => r.scope === "global")?.credits ?? 0;
  }
  return credits >= DAILY_CREDITS - 1 ? 0 : Math.max(0, DAILY_STORIES - used);
}
