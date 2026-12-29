/**
 * Browser side of private rooms. These requests are plain fetches on purpose:
 * no Sarvam key header is ever attached to anything sent to a room.
 */
import type { RoomView } from "@/server/rooms";

export class RoomProblem extends Error {
  constructor(
    public code: string,
    message = "",
  ) {
    super(message || code);
  }
}

export async function roomCall<T = { ok: true }>(body: Record<string, unknown>): Promise<T> {
  let res: Response;
  try {
    res = await fetch("/api/room", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new RoomProblem("network");
  }
  const json = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
  if (!res.ok) throw new RoomProblem(json.error ?? (res.status === 429 ? "busy" : "unavailable"), json.message);
  return json as T;
}

export const ROOM_PROBLEMS: Record<string, string> = {
  gone: "This room doesn't exist any more. It may have expired or been ended by the host.",
  forbidden: "You're no longer in this room.",
  passcode: "That passcode didn't match.",
  full: "This room is full.",
  network: "Connection lost. Trying again…",
  unavailable: "The room service is unavailable right now (it needs a database, or a free-tier limit was hit). Nothing is lost; try again shortly.",
  bad: "That didn't go through. Please try again.",
  busy: "Too many requests. Wait a moment.",
};
export const roomProblem = (e: unknown) => {
  const p = e instanceof RoomProblem ? e : new RoomProblem("network");
  return p.code === "bad" && p.message !== "bad" ? p.message : (ROOM_PROBLEMS[p.code] ?? ROOM_PROBLEMS.unavailable);
};

const key = (code: string) => `rm-room:${code}`;
export const savedSeat = (code: string): string | null => {
  try {
    return localStorage.getItem(key(code));
  } catch {
    return null;
  }
};
export const saveSeat = (code: string, token: string | null) => {
  try {
    if (token) localStorage.setItem(key(code), token);
    else localStorage.removeItem(key(code));
  } catch {
    // Without storage a refresh asks for the name again.
  }
};

export type { RoomView };

/** Supabase Realtime only says "something changed"; the data always comes from our API. */
export async function liveChannel(code: string, onPing: () => void, onStatus: (live: boolean) => void): Promise<{ ping: () => void; close: () => void } | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return null;
  try {
    const { createClient } = await import("@supabase/supabase-js");
    const client = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
    const channel = client.channel(`rm-room:${code}`);
    channel.on("broadcast", { event: "ping" }, onPing).subscribe((status) => onStatus(status === "SUBSCRIBED"));
    return {
      ping: () => void channel.send({ type: "broadcast", event: "ping", payload: {} }),
      close: () => void client.removeChannel(channel),
    };
  } catch {
    return null;
  }
}
