/**
 * Sessions, response cache and daily quota. Postgres (Supabase works: use its
 * connection string as DATABASE_URL) through Drizzle. Without a usable database
 * the cache and quota fall back to memory, and the story session travels with
 * the browser as an encrypted blob, so any server instance can continue it.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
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

/** After a failed connection, wait this long before trying the database again. */
const RETRY_DB_MS = 30_000;
let failedAt = 0;

/** Creates the tables on first use, so a fresh Supabase project needs no manual step. */
function database(): Promise<Db | null> {
  if (!process.env.DATABASE_URL || (failedAt && Date.now() - failedAt < RETRY_DB_MS)) return Promise.resolve(null);
  ready ??= (async () => {
    const { db } = await import("@/db");
    for (const q of DDL) await db.execute(sql.raw(q));
    failedAt = 0;
    return db;
  })().catch((e) => {
    // A wrong or paused database must not stop stories being made.
    console.warn("[rangmanch] database unavailable, carrying sessions in the browser:", e instanceof Error ? e.message : e);
    ready = null;
    failedAt = Date.now();
    return null;
  });
  return ready;
}

export const hasDatabase = async () => Boolean(await database());

/* ---------- sessions carried by the browser (no database) ---------- */

/** storyId -> session field -> sealed value. */
export type Sealed = Record<string, Record<string, string>>;
interface Carry {
  secret: Buffer;
  incoming: Sealed;
  outgoing: Sealed;
}
const carried = new AsyncLocalStorage<Carry>();

// The id and field are authenticated, so a blob cannot be moved to another story or field.
function seal(secret: Buffer, id: string, field: string, value: unknown): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", secret, iv);
  cipher.setAAD(Buffer.from(`${id}|${field}`));
  const data = Buffer.concat([cipher.update(gzipSync(JSON.stringify(value))), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
}

function unseal(secret: Buffer, id: string, field: string, blob: string): unknown {
  try {
    const raw = Buffer.from(blob, "base64");
    const decipher = createDecipheriv("aes-256-gcm", secret, raw.subarray(0, 12));
    decipher.setAAD(Buffer.from(`${id}|${field}`));
    decipher.setAuthTag(raw.subarray(12, 28));
    return JSON.parse(gunzipSync(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]), { maxOutputLength: 2_000_000 }).toString());
  } catch {
    return undefined; // tampered with, or sealed under another key
  }
}

/** Runs one request with the sessions it brought, and returns what changed. */
export async function carrying<T>(secret: string, incoming: Sealed, job: () => Promise<T>): Promise<{ value: T; outgoing: Sealed }> {
  const carry: Carry = { secret: createHash("sha256").update(`rm-session|${secret}`).digest(), incoming, outgoing: {} };
  const value = await carried.run(carry, job);
  return { value, outgoing: carry.outgoing };
}

function writeCarried(id: string, data: object): void {
  const carry = carried.getStore();
  if (!carry) return;
  for (const [field, value] of Object.entries(data)) {
    if (value === undefined) continue;
    const blob = seal(carry.secret, id, field, value);
    (carry.outgoing[id] ??= {})[field] = blob;
    (carry.incoming[id] ??= {})[field] = blob;
  }
}

/**
 * The story was carried here, but it cannot be read: sealed under another
 * secret, or tampered with. That is not a bad request, it is a story that no
 * longer exists on this server, and the caller is told so it can say so.
 */
export class SessionLost extends Error {
  constructor(public id: string) {
    super(`session lost ${id}`);
  }
}

function readCarried(id: string): Record<string, unknown> | null {
  const carry = carried.getStore();
  const fields = carry?.incoming[id];
  if (!carry || !fields) return null;
  const out: Record<string, unknown> = {};
  for (const [field, blob] of Object.entries(fields)) {
    const value = unseal(carry.secret, id, field, blob);
    // One field that cannot be read means the whole story cannot be trusted.
    if (value === undefined) throw new SessionLost(id);
    out[field] = value;
  }
  return "mode" in out ? out : null;
}

const mem = {
  cache: new Map<string, unknown>(),
  usage: new Map<string, number>(),
};

/* ---------- sessions ---------- */

export const newStoryId = () => `rm-${randomUUID().slice(0, 18)}`;

export async function createSession(id: string, data: object): Promise<void> {
  const db = await database();
  if (!db) return writeCarried(id, data);
  await db.execute(sql`insert into rm_sessions (id, data) values (${id}, ${JSON.stringify(data)}::jsonb) on conflict (id) do update set data = excluded.data`);
}

export async function getSession<T>(id: string): Promise<T | null> {
  const db = await database();
  if (!db) return readCarried(id) as T | null;
  const res = await db.execute(sql`select data from rm_sessions where id = ${id}`);
  return (res.rows[0]?.data as T) ?? null;
}

/** Merges top-level keys, so parallel requests do not overwrite each other. */
export async function patchSession(id: string, patch: object): Promise<void> {
  const db = await database();
  if (!db) return writeCarried(id, patch);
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

/** Takes one of `limit` places under `scope`, atomically across server instances. */
export const claim = (scope: string, limit: number) => take(scope, "stories", 1, limit);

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

/** A small daily counter (per visitor) for the heavier studio jobs. Same table, no schema change. */
export async function reserveCount(own: boolean, scope: string, limit: number): Promise<void> {
  if (own) return;
  if (!(await take(scope, "stories", 1, limit))) throw new QuotaExhausted();
}
