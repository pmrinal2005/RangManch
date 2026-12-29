/**
 * Private "Pass-the-Mic" rooms. All room state lives in Postgres (Supabase Free
 * Tier: use its pooler string as DATABASE_URL). Only this server reads the
 * tables (RLS on, no policies). The host's Sarvam key is never sent here.
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";

export const ROOM_HOURS = 24;
export const MAX_PLAYERS = 6;
/** A player not heard from for this long shows as away. */
const AWAY_MS = 9000;

export interface Player {
  id: string;
  name: string;
  tokenHash: string;
  host: boolean;
  seen: number;
}
export interface RoomData {
  language: string;
  options: { turnStyle: "round" | "pass" | "host"; whispers: boolean };
  passHash: string | null;
  badPass: number;
  phase: "lobby" | "turn" | "weaving" | "playing" | "handoff";
  players: Player[];
  turn: string | null;
  /** Private to the host: what the current player sent. */
  submission: { at: number; by: string; text: string; audioClip: string | null; whisper: { who: string; cue: string } | null } | null;
  beat: { n: number; by: string; playAt: number; durationMs: number; clip: string } | null;
  cast: { id: string; name: string }[];
  /** Private: the generation session behind the beats. */
  storyId: string | null;
  recap: string[];
  reactions: { id: number; emoji: string; by: string; at: number }[];
  notice: string | null;
}
export interface Room {
  code: string;
  data: RoomData;
  version: number;
}

export class RoomError extends Error {
  constructor(
    public code: "unavailable" | "gone" | "forbidden" | "passcode" | "full" | "bad",
    message?: string,
  ) {
    super(message ?? code);
  }
}

export const sha = (s: string) => createHash("sha256").update(`rm-room|${s}`).digest("hex");
export const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
export const newToken = () => randomBytes(24).toString("base64url");
export const newCode = () => randomBytes(9).toString("base64url");

let ready: Promise<typeof import("@/db").db> | null = null;
async function database() {
  if (!process.env.DATABASE_URL) throw new RoomError("unavailable");
  ready ??= (async () => {
    const { db } = await import("@/db");
    await db.execute(sql`create table if not exists rm_rooms (code text primary key, data jsonb not null, version integer not null default 0, expires_at timestamptz not null)`);
    await db.execute(sql`create table if not exists rm_room_clips (id text primary key, room_code text not null references rm_rooms(code) on delete cascade, data jsonb not null, created_at timestamptz not null default now())`);
    await db.execute(sql`alter table rm_rooms enable row level security`);
    await db.execute(sql`alter table rm_room_clips enable row level security`);
    return db;
  })().catch((e) => {
    console.warn("[rangmanch] rooms database unavailable:", e instanceof Error ? e.message : e);
    ready = null;
    throw new RoomError("unavailable");
  });
  return ready;
}

export async function insertRoom(code: string, data: RoomData): Promise<void> {
  const db = await database();
  // Old rooms and their clips are cleared whenever a new one is opened.
  await db.execute(sql`delete from rm_rooms where expires_at < now()`);
  await db.execute(sql`insert into rm_rooms (code, data, expires_at) values (${code}, ${JSON.stringify(data)}::jsonb, now() + make_interval(hours => ${ROOM_HOURS}))`);
}

export async function readRoom(code: string): Promise<Room> {
  const db = await database();
  const res = await db.execute(sql`select data, version from rm_rooms where code = ${code} and expires_at > now()`);
  const row = res.rows[0];
  if (!row) throw new RoomError("gone");
  return { code, data: row.data as RoomData, version: Number(row.version) };
}

/** Optimistic update: two players acting at once never overwrite each other. */
export async function mutate<T>(code: string, job: (data: RoomData) => T): Promise<{ room: Room; value: T }> {
  const db = await database();
  for (let attempt = 0; attempt < 6; attempt++) {
    const room = await readRoom(code);
    const value = job(room.data);
    const res = await db.execute(
      sql`update rm_rooms set data = ${JSON.stringify(room.data)}::jsonb, version = version + 1 where code = ${code} and version = ${room.version}`,
    );
    if (res.rowCount) return { room: { ...room, version: room.version + 1 }, value };
    await new Promise((r) => setTimeout(r, 40 + Math.random() * 80));
  }
  throw new RoomError("bad", "busy");
}

export async function deleteRoom(code: string): Promise<void> {
  const db = await database();
  await db.execute(sql`delete from rm_rooms where code = ${code}`);
}
export async function putClip(code: string, data: unknown): Promise<string> {
  const db = await database();
  const id = newCode();
  await db.execute(sql`insert into rm_room_clips (id, room_code, data) values (${id}, ${code}, ${JSON.stringify(data)}::jsonb)`);
  return id;
}
export async function getClip<T>(code: string, id: string): Promise<T | null> {
  const db = await database();
  const res = await db.execute(sql`select data from rm_room_clips where id = ${id} and room_code = ${code}`);
  return (res.rows[0]?.data as T) ?? null;
}
export async function dropClips(code: string, keep: string[]): Promise<void> {
  const db = await database();
  const res = await db.execute(sql`select id from rm_room_clips where room_code = ${code}`);
  for (const row of res.rows) if (!keep.includes(String(row.id))) await db.execute(sql`delete from rm_room_clips where id = ${String(row.id)}`);
}

export function memberOf(data: RoomData, token: string): Player {
  const hash = sha(token);
  const player = data.players.find((p) => same(p.tokenHash, hash));
  if (!player) throw new RoomError("forbidden");
  return player;
}

/** The player after `from` in the current order. */
export function nextPlayer(data: RoomData, from: string | null): string | null {
  if (!data.players.length) return null;
  const at = data.players.findIndex((p) => p.id === from);
  return data.players[(at + 1) % data.players.length].id;
}

/** Time-based phase changes happen on read, so they work even if the host's tab sleeps. */
export function due(data: RoomData, now = Date.now()): boolean {
  return data.phase === "playing" && Boolean(data.beat) && now > data.beat!.playAt + data.beat!.durationMs + 600;
}
export function advance(data: RoomData, now = Date.now()): void {
  if (!due(data, now)) return;
  if (data.options.turnStyle === "round") {
    data.turn = nextPlayer(data, data.turn);
    data.phase = "turn";
  } else data.phase = "handoff";
}

/** What one member may see: no hashes, and no one else's submission or whisper. */
export function view(room: Room, me: Player) {
  const d = room.data;
  const now = Date.now();
  return {
    code: room.code,
    version: room.version,
    now,
    me: { id: me.id, host: me.host },
    language: d.language,
    options: d.options,
    phase: d.phase,
    turn: d.turn,
    players: d.players.map((p) => ({ id: p.id, name: p.name, host: p.host, away: now - p.seen > AWAY_MS })),
    beat: d.beat,
    cast: d.cast,
    recap: d.recap,
    reactions: d.reactions.filter((r) => now - r.at < 6000),
    notice: d.notice,
    /** Non-zero for the host while a turn is waiting to be made. */
    job: me.host && d.phase === "weaving" ? (d.submission?.at ?? 0) : 0,
  };
}
export type RoomView = ReturnType<typeof view>;
