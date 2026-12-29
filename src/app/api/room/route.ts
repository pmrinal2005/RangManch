/** Room actions. This route never talks to Sarvam and never receives an API key. */
import { z } from "zod";
import {
  advance,
  deleteRoom,
  dropClips,
  due,
  getClip,
  insertRoom,
  MAX_PLAYERS,
  memberOf,
  mutate,
  newCode,
  newToken,
  nextPlayer,
  putClip,
  readRoom,
  RoomError,
  same,
  sha,
  view,
  type RoomData,
} from "@/server/rooms";

export const dynamic = "force-dynamic";

const Code = z.string().regex(/^[\w-]{8,24}$/);
const Token = z.string().min(20).max(80);
const Name = z.string().trim().min(1).max(20);
const who = { code: Code, token: Token };
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), name: Name, language: z.string().max(3), turnStyle: z.enum(["round", "pass", "host"]), whispers: z.boolean(), passcode: z.string().regex(/^\d{4}$/).optional() }),
  z.object({ action: z.literal("peek"), code: Code }),
  z.object({ action: z.literal("join"), code: Code, name: Name, passcode: z.string().max(4).optional() }),
  z.object({ action: z.literal("state"), ...who }),
  z.object({ action: z.literal("start"), ...who }),
  z.object({ action: z.literal("submit"), ...who, text: z.string().trim().max(400).default(""), audio: z.string().max(1_500_000).optional(), mime: z.string().max(60).optional(), whisper: z.object({ who: z.string().max(60), cue: z.string().trim().min(1).max(160) }).optional() }),
  z.object({ action: z.literal("take"), ...who }),
  z.object({ action: z.literal("publish"), ...who, job: z.number(), payload: z.record(z.string(), z.unknown()), durationMs: z.number().min(500).max(90_000), cast: z.array(z.object({ id: z.string().max(60), name: z.string().max(60) })).max(30), recap: z.string().max(600) }),
  z.object({ action: z.literal("fail"), ...who, job: z.number(), notice: z.string().max(200) }),
  z.object({ action: z.literal("clip"), ...who, id: Code }),
  z.object({ action: z.literal("skip"), ...who }),
  z.object({ action: z.literal("pass"), ...who, to: z.string().max(24) }),
  z.object({ action: z.literal("reorder"), ...who, player: z.string().max(24), dir: z.union([z.literal(-1), z.literal(1)]) }),
  z.object({ action: z.literal("remove"), ...who, player: z.string().max(24) }),
  z.object({ action: z.literal("end"), ...who }),
  z.object({ action: z.literal("react"), ...who, emoji: z.enum(["👏", "😂", "😮", "🔥"]) }),
]);

const STATUS = { unavailable: 503, gone: 404, forbidden: 403, passcode: 401, full: 409, bad: 409 } as const;
const fail = (e: unknown) => {
  if (e instanceof RoomError) return Response.json({ error: e.code, message: e.message }, { status: STATUS[e.code] });
  console.error("[rangmanch] room:", e instanceof Error ? e.message : e);
  return Response.json({ error: "unavailable" }, { status: 503 });
};

const hostOnly = (data: RoomData, token: string) => {
  const me = memberOf(data, token);
  if (!me.host) throw new RoomError("forbidden");
  return me;
};

export async function POST(req: Request) {
  if (Number(req.headers.get("content-length") ?? 0) > 4_000_000) return Response.json({ error: "bad" }, { status: 413 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "bad" }, { status: 422 });
  const b = parsed.data;
  try {
    if (b.action === "create") {
      const code = newCode();
      const token = newToken();
      const host = { id: newCode(), name: b.name, tokenHash: sha(token), host: true, seen: Date.now() };
      await insertRoom(code, {
        language: b.language,
        options: { turnStyle: b.turnStyle, whispers: b.whispers },
        passHash: b.passcode ? sha(`${code}|${b.passcode}`) : null,
        badPass: 0,
        phase: "lobby",
        players: [host],
        turn: host.id,
        submission: null,
        beat: null,
        cast: [],
        storyId: null,
        recap: [],
        reactions: [],
        notice: null,
      });
      return Response.json({ code, token });
    }
    if (b.action === "peek") {
      const { data } = await readRoom(b.code);
      return Response.json({ needsPasscode: Boolean(data.passHash), players: data.players.length });
    }
    if (b.action === "join") {
      const token = newToken();
      const { value } = await mutate(b.code, (d) => {
        if (d.passHash) {
          if (d.badPass >= 20) return "locked";
          if (!same(d.passHash, sha(`${b.code}|${b.passcode ?? ""}`))) {
            d.badPass++;
            return "passcode";
          }
        }
        if (d.players.length >= MAX_PLAYERS) return "full";
        const taken = d.players.some((p) => p.name.toLowerCase() === b.name.toLowerCase());
        d.players.push({ id: newCode(), name: taken ? `${b.name.slice(0, 17)} ${d.players.length + 1}` : b.name, tokenHash: sha(token), host: false, seen: Date.now() });
        return "ok";
      });
      if (value === "full") throw new RoomError("full");
      if (value !== "ok") throw new RoomError("passcode");
      return Response.json({ code: b.code, token });
    }

    if (b.action === "state") {
      let room = await readRoom(b.code);
      const me = memberOf(room.data, b.token);
      // Heartbeats are written sparingly to stay inside the free tier.
      if (Date.now() - me.seen > 3000 || due(room.data)) {
        ({ room } = await mutate(b.code, (d) => {
          memberOf(d, b.token).seen = Date.now();
          advance(d);
        }));
      }
      return Response.json(view(room, memberOf(room.data, b.token)));
    }
    if (b.action === "end") {
      hostOnly((await readRoom(b.code)).data, b.token);
      await deleteRoom(b.code);
      return Response.json({ ok: true });
    }
    if (b.action === "clip") {
      const { data } = await readRoom(b.code);
      memberOf(data, b.token);
      // Only the published beat can be fetched: turn audio is for the host alone.
      if (data.beat?.clip !== b.id) throw new RoomError("gone");
      return Response.json({ data: await getClip(b.code, b.id) });
    }
    if (b.action === "take") {
      const { data } = await readRoom(b.code);
      hostOnly(data, b.token);
      const s = data.submission;
      if (data.phase !== "weaving" || !s) return Response.json({ submission: null });
      const clip = s.audioClip ? await getClip<{ audio: string; mime: string }>(b.code, s.audioClip) : null;
      return Response.json({ submission: { at: s.at, text: s.text, audio: clip?.audio ?? null, mime: clip?.mime ?? null, whisper: s.whisper, name: data.players.find((p) => p.id === s.by)?.name ?? "A friend", by: s.by }, storyId: data.storyId, recap: data.recap });
    }
    if (b.action === "submit") {
      const before = await readRoom(b.code);
      const me = memberOf(before.data, b.token);
      if (before.data.phase !== "turn" || before.data.turn !== me.id) throw new RoomError("bad", "It is not your turn.");
      if (!b.text && !b.audio) throw new RoomError("bad", "Say or type something first.");
      const audioClip = b.audio ? await putClip(b.code, { audio: b.audio, mime: b.mime ?? "audio/webm" }) : null;
      await mutate(b.code, (d) => {
        const p = memberOf(d, b.token);
        if (d.phase !== "turn" || d.turn !== p.id) throw new RoomError("bad", "It is not your turn.");
        p.seen = Date.now();
        d.submission = { at: Date.now(), by: p.id, text: b.text, audioClip, whisper: d.options.whispers ? (b.whisper ?? null) : null };
        d.phase = "weaving";
        d.notice = null;
      });
      return Response.json({ ok: true });
    }
    if (b.action === "publish") {
      hostOnly((await readRoom(b.code)).data, b.token);
      const clip = await putClip(b.code, b.payload);
      await mutate(b.code, (d) => {
        hostOnly(d, b.token);
        if (d.phase !== "weaving" || d.submission?.at !== b.job) throw new RoomError("bad", "This turn was skipped.");
        const n = (d.beat?.n ?? 0) + 1;
        // A short buffer lets every device fetch the beat and start together.
        d.beat = { n, by: d.submission.by, playAt: Date.now() + 4500, durationMs: b.durationMs, clip };
        d.cast = b.cast;
        d.recap = [...d.recap, b.recap].slice(-12);
        d.phase = "playing";
        d.submission = null;
      });
      await dropClips(b.code, [clip]);
      return Response.json({ ok: true });
    }

    await mutate(b.code, (d) => {
      const me = memberOf(d, b.token);
      me.seen = Date.now();
      switch (b.action) {
        case "react":
          d.reactions = [...d.reactions.filter((r) => Date.now() - r.at < 6000), { id: Date.now() + Math.floor(Math.random() * 1000), emoji: b.emoji, by: me.name, at: Date.now() }].slice(-20);
          break;
        case "pass": {
          const allowed = me.host || (d.options.turnStyle === "pass" && d.turn === me.id);
          if (d.phase !== "handoff" || !allowed || !d.players.some((p) => p.id === b.to)) throw new RoomError("forbidden");
          d.turn = b.to;
          d.phase = "turn";
          break;
        }
        case "start":
          hostOnly(d, b.token);
          if (d.phase === "lobby") {
            d.phase = "turn";
            d.turn = d.players[0].id;
          }
          break;
        case "fail":
          hostOnly(d, b.token);
          if (d.phase === "weaving" && d.submission?.at === b.job) {
            d.phase = "turn";
            d.submission = null;
            d.notice = b.notice;
          }
          break;
        case "skip":
          hostOnly(d, b.token);
          if (d.phase !== "lobby") {
            d.turn = nextPlayer(d, d.turn);
            d.phase = "turn";
            d.submission = null;
            d.notice = "The host passed the mic on.";
          }
          break;
        case "reorder": {
          hostOnly(d, b.token);
          const i = d.players.findIndex((p) => p.id === b.player);
          const j = i + b.dir;
          if (i >= 0 && j >= 0 && j < d.players.length) [d.players[i], d.players[j]] = [d.players[j], d.players[i]];
          break;
        }
        case "remove": {
          hostOnly(d, b.token);
          const target = d.players.find((p) => p.id === b.player);
          if (!target || target.host) break;
          if (d.turn === target.id) {
            d.turn = nextPlayer(d, target.id);
            if (d.phase === "weaving") d.phase = "turn";
            d.submission = null;
          }
          d.players = d.players.filter((p) => p.id !== target.id);
          break;
        }
      }
    });
    return Response.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
