import { allEntities } from "@/server/acts";
import { CLEF_STATE, castOptions, clefQuestions, clefResult } from "@/server/clef";
import { POST as sample } from "@/server/sample/clef-check";
import { formBody, Invalid, route } from "@/server/route";
import { decide } from "@/server/sarvam";
import { getSession, patchSession, reserveCredits } from "@/server/store";
import type { Session } from "@/server/story";

export const maxDuration = 30;
/**
 * PROVISIONAL. 0.3 is a compromise from AI-labelled drawings with only two true
 * negatives, so it is not validated (docs/live/threshold-sensitivity.json).
 * Re-derive with blind labels and at least 10 broken drawings:
 * scripts/calibrate-clef.mjs label --blind, then score.
 */
const PASS = Number(process.env.CLEF_PASS_THRESHOLD) || 0.3;

/** The browser's PNG is untrusted: its verdict only affects this session. */
export function POST(req: Request) {
  return route(req, sample, async (r, key) => {
    const form = await formBody(r);
    const image = form.get("image");
    if (!(image instanceof Blob) || image.type !== "image/png" || image.size > 300_000) throw new Invalid("image");
    const storyId = String(form.get("storyId") ?? "");
    const assetId = String(form.get("assetId") ?? "");
    const session = await getSession<Session>(storyId);
    const everyone = session?.spine ? allEntities(session) : [];
    const e = everyone.find((x) => x.id === assetId);
    // Minor props skip the blind test during live play.
    if (!session || !e || !e.hero) return Response.json({ ok: true });
    try {
      // "Lion or monkey?": the rest of a creative story's cast competes too.
      const castmates = session.mode === "open" ? everyone.filter((x) => x.id !== e.id && x.kind !== "human").map((x) => x.nameEn.trim()) : [];
      const { options, cast } = castOptions(e.nameEn, e.confusablesEn, castmates);
      await reserveCredits(key.own, 0.05);
      const png = `data:image/png;base64,${Buffer.from(await image.arrayBuffer()).toString("base64")}`;
      const answers = await decide(key, "clef", CLEF_STATE, clefQuestions(options), [png]);
      const { ok, top } = clefResult(answers.what, options, e.nameEn, PASS, cast);
      // Recorded for this session only. It never approves or changes a shared drawing.
      if (!ok) await patchSession(storyId, { [`clef:${assetId}`]: top });
      return Response.json({ ok });
    } catch (err) {
      // Clef unavailable: skip the blind test rather than hold the story.
      console.warn("[rangmanch] clef skipped:", err instanceof Error ? err.message : err);
      return Response.json({ ok: true });
    }
  });
}
