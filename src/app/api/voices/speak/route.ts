/** One line in a cloned voice. Deliberately not cached on the server: it is somebody's real voice. */
import { z } from "zod";
import { LangSchema } from "@/lib/contracts";
import { bcp47, sfetch } from "@/server/sarvam";
import { reserveCredits } from "@/server/store";
import { owns, reply, withKey } from "@/server/studio";

export const maxDuration = 45;
const Body = z.object({ voiceId: z.string().regex(/^[\w-]{4,80}$/), token: z.string().max(80).optional(), language: LangSchema, text: z.string().trim().min(1).max(400) });

export function POST(req: Request) {
  return withKey(req, async (key) => {
    const body = Body.safeParse(await req.json().catch(() => null));
    if (!body.success) return reply(422, { error: "rejected" });
    const { voiceId, token, language, text } = body.data;
    if (!owns(key, `voice:${voiceId}`, token)) return reply(403, { error: "not-yours" });
    await reserveCredits(key.own, (text.length * 2) / 1000);
    const res = (await sfetch(key, "/voices/clone", {
      timeoutMs: 22_000,
      form: () => {
        const f = new FormData();
        f.set("voice_id", voiceId);
        f.set("text", text);
        f.set("language_code", bcp47(language));
        f.set("output_audio_codec", "mp3");
        f.set("speech_sample_rate", "24000");
        return f;
      },
    })) as { audio_b64?: string; audio?: string };
    const audioBase64 = res.audio_b64 ?? res.audio;
    if (!audioBase64) return reply(503, { error: "unavailable" });
    return Response.json({ audioBase64 });
  });
}
