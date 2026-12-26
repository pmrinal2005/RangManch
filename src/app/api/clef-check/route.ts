import { CLEF_STATE, clefOptions, clefQuestions, clefResult } from "@/server/clef";
import { POST as sample } from "@/server/sample/clef-check";
import { formBody, Invalid, route } from "@/server/route";
import { decide } from "@/server/sarvam";
import { getSession, patchSession, reserveCredits } from "@/server/store";
import type { Session } from "@/server/story";

export const maxDuration = 30;
/**
 * Calibrated on 30 live drawings (AI-labelled): 0.3 agreed on 22, 0.6 on 19, with
 * one bad drawing passed at both. Re-run scripts/calibrate-clef.mjs with your own
 * labels, then set CLEF_PASS_THRESHOLD.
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
    const e = session?.spine?.entities.find((x) => x.id === assetId);
    // Minor props skip the blind test during live play.
    if (!session || !e || !e.hero) return Response.json({ ok: true });
    try {
      const options = clefOptions(e.nameEn, e.confusablesEn);
      await reserveCredits(key.own, 0.05);
      const png = `data:image/png;base64,${Buffer.from(await image.arrayBuffer()).toString("base64")}`;
      const answers = await decide(key, "clef", CLEF_STATE, clefQuestions(options), [png]);
      const { ok, top } = clefResult(answers.what, options, e.nameEn, PASS);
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
