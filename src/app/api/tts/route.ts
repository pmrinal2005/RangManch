import { z } from "zod";
import { LangSchema } from "@/lib/contracts";
import { POST as sample } from "@/server/sample/tts";
import { Invalid, jsonBody, route } from "@/server/route";
import { speak, TTS_MODEL } from "@/server/sarvam";
import { cacheGet, cachePut, getSession, hashOf, reserveCredits } from "@/server/store";
import type { Session } from "@/server/story";
import { voiceFor } from "@/server/voices";

export const maxDuration = 30;
const Body = z.object({ storyId: z.string().max(60), language: LangSchema, lineId: z.string().regex(/^[a-z0-9-]{1,40}$/i), text: z.string().min(1).max(240), speaker: z.string().max(60) });

export function POST(req: Request) {
  return route(req, sample, async (r, key) => {
    const { storyId, language, lineId, text, speaker } = await jsonBody(r, Body);
    const session = await getSession<Session>(storyId);
    if (!session?.spine) throw new Invalid("storyId");
    const voice = voiceFor(language, speaker, session.spine.entities);
    const hash = hashOf(TTS_MODEL, "tts1", { language, voice, codec: "mp3" }, text);
    let audioBase64 = await cacheGet<string>(hash);
    if (!audioBase64) {
      await reserveCredits(key.own, (text.length * 2) / 1000);
      audioBase64 = await speak(key, text, language, voice);
      await cachePut(hash, "tts", audioBase64);
    }
    return Response.json({ lineId, mime: "audio/mpeg", audioBase64 });
  });
}
