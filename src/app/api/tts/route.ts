import { allEntities } from "@/server/acts";
import { z } from "zod";
import { roleOf } from "@/fixtures/cast";
import { buildStory, isFixtureId } from "@/fixtures/stories";
import { LangSchema } from "@/lib/contracts";
import { POST as sample } from "@/server/sample/tts";
import { Invalid, jsonBody, route } from "@/server/route";
import { keyFrom, speak, TTS_MODEL } from "@/server/sarvam";
import { speakable } from "@/server/drillScript";
import { cacheGet, cachePut, getSession, hashOf, reserveCredits } from "@/server/store";
import type { Session } from "@/server/story";
import { castVoice, VOICES } from "@/server/voices";

export const maxDuration = 30;
const Body = z.object({ storyId: z.string().max(60), language: LangSchema, lineId: z.string().regex(/^[a-z0-9-]{1,40}$/i), text: z.string().min(1).max(240), speaker: z.string().max(60) });
/**
 * ?live=1 speaks one showcase line that has no recording, so a showcase is never
 * silent while a key is in use. The words and the voice come from the bundled story
 * here, never from the request, so this cannot be used as a free TTS proxy.
 */
const Live = z.object({ storyId: z.string().max(60), language: LangSchema, lineId: z.string().regex(/^[a-z0-9-]{1,40}$/i) });

async function liveShowcaseLine(req: Request): Promise<Response> {
  const key = keyFrom(req);
  // No key: the page falls back to captions.
  if (!key) return Response.json({ field: "key" }, { status: 422 });
  try {
    const { storyId, language, lineId } = await jsonBody(req, Live);
    if (!isFixtureId(storyId)) throw new Invalid("storyId");
    const role = roleOf(storyId, lineId);
    if (!role) throw new Invalid("lineId");
    const { story, scenes } = buildStory(storyId, language);
    const text = story.question.reaskId === lineId ? story.question.reask : Object.values(scenes)
      .flatMap((s) => s.lines)
      .find((l) => l.id === lineId)?.text;
    if (!text) throw new Invalid("lineId");
    const set = VOICES[language];
    const speaker = role === "N" ? set.narrator : role === "M" ? set.male[0] : set.female[0];
    const hash = hashOf(TTS_MODEL, "tts1", { language, voice: speaker, codec: "mp3" }, text);
    let audioBase64 = await cacheGet<string>(hash);
    if (!audioBase64) {
      await reserveCredits(key.own, (text.length * 2) / 1000);
      audioBase64 = await speak(key, text, language, speaker);
      await cachePut(hash, "tts", audioBase64);
    }
    return Response.json({ lineId, mime: "audio/mpeg", audioBase64 });
  } catch (e) {
    return Response.json({ field: e instanceof Invalid ? e.field : "upstream" }, { status: e instanceof Invalid ? 422 : 503 });
  }
}

export function POST(req: Request) {
  if (new URL(req.url).searchParams.has("live")) return liveShowcaseLine(req);
  return route(req, sample, async (r, key) => {
    const { storyId, language, lineId, text, speaker } = await jsonBody(r, Body);
    const session = await getSession<Session>(storyId);
    if (!session?.spine) throw new Invalid("storyId");
    const { speaker: voice, pace, pitch } = castVoice(language, speaker, allEntities(session));
    const spoken = session.mode === "drill" ? speakable(text) : text;
    const hash = hashOf(TTS_MODEL, "tts2", { language, voice, pace, pitch, codec: "mp3" }, spoken);
    let audioBase64 = await cacheGet<string>(hash);
    if (!audioBase64) {
      await reserveCredits(key.own, (spoken.length * 2) / 1000);
      audioBase64 = await speak(key, spoken, language, voice, { pace, pitch });
      await cachePut(hash, "tts", audioBase64);
    }
    return Response.json({ lineId, mime: "audio/mpeg", audioBase64 });
  });
}
