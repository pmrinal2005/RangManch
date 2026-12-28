/** "Apni Awaaz": create a cloned voice from a short clip, or delete one. Nothing is stored here. */
import { z } from "zod";
import { LangSchema } from "@/lib/contracts";
import { bcp47, sfetch } from "@/server/sarvam";
import { ipScope, reserveCount, reserveCredits } from "@/server/store";
import { owns, reply, sign, withKey } from "@/server/studio";

export const maxDuration = 60;
const MAX_CLIP_BYTES = 2 * 1024 * 1024;
/** Voices a visitor may create per day on the shared key: the workspace has limited slots. */
const DAILY_VOICES = 2;

export function POST(req: Request) {
  return withKey(req, async (key) => {
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    const name = String(form?.get("name") ?? "").trim().slice(0, 40);
    const language = LangSchema.safeParse(form?.get("language"));
    // Consent is required by this app; it is checked here and never assumed.
    if (form?.get("consent") !== "yes") return reply(422, { error: "consent" });
    if (!(file instanceof Blob) || !file.size || file.size > MAX_CLIP_BYTES || !name || !language.success) return reply(422, { error: "rejected" });
    await reserveCount(key.own, `voice:${ipScope(req)}`, DAILY_VOICES);
    // No per-creation price is published: 2 is a cautious allowance against the shared daily cap.
    await reserveCredits(key.own, 2);
    const clip = new Blob([await file.arrayBuffer()], { type: "audio/wav" });
    const res = (await sfetch(key, "/voices/create", {
      once: true,
      timeoutMs: 55_000,
      form: () => {
        const f = new FormData();
        f.set("file", clip, "reference.wav");
        f.set("name", `Rangmanch ${name}`);
        f.set("language", bcp47(language.data));
        return f;
      },
    })) as { data?: { voice_id?: string } };
    const voiceId = res.data?.voice_id;
    if (!voiceId) return reply(503, { error: "unavailable" });
    return Response.json({ voiceId, token: sign(key, `voice:${voiceId}`), owner: key.own ? "own" : "server" });
  });
}

const Remove = z.object({ voiceId: z.string().regex(/^[\w-]{4,80}$/), token: z.string().max(80).optional() });

export function DELETE(req: Request) {
  return withKey(req, async (key) => {
    const body = Remove.safeParse(await req.json().catch(() => null));
    if (!body.success) return reply(422, { error: "rejected" });
    const { voiceId, token } = body.data;
    if (!owns(key, `voice:${voiceId}`, token)) return reply(403, { error: "not-yours" });
    // A 404 comes back as "gone", which the page treats as deleted.
    await sfetch(key, `/voices/delete/${encodeURIComponent(voiceId)}`, { method: "DELETE" });
    return Response.json({ deleted: true });
  });
}
