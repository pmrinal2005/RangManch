import { POST as sample } from "@/server/sample/clef-check";
import { formBody, Invalid, route } from "@/server/route";
import { decide } from "@/server/sarvam";
import { getSession, patchSession, reserveCredits } from "@/server/store";
import type { Session } from "@/server/story";

export const maxDuration = 30;
const PASS = 0.6; // tune on 30 hand-labelled drawings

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
    if (!session || !e) return Response.json({ ok: true });
    try {
      const options = [e.nameEn, ...e.confusablesEn.slice(0, 4), "unrecognisable"]
        .map((label) => ({ label, order: Math.random() }))
        .sort((a, b) => a.order - b.order)
        .map((o) => o.label);
      await reserveCredits(key.own, 0.05);
      const answers = await decide(
        key,
        "clef",
        "A flat storybook drawing on a white background.",
        { what: { type: "choice", instructions: "What does this drawing show?", criteria: Object.fromEntries(options.map((o, i) => [`o${i}`, o])) } },
        [`data:image/png;base64,${Buffer.from(await image.arrayBuffer()).toString("base64")}`],
      );
      const p = answers.what?.probabilities ?? {};
      const ok = (p[`o${options.indexOf(e.nameEn)}`] ?? 0) >= PASS;
      if (!ok) await patchSession(storyId, { [`clef:${assetId}`]: options[Number(answers.what?.choice?.slice(1))] ?? "unrecognisable" });
      return Response.json({ ok });
    } catch (err) {
      // Clef unavailable: skip the blind test rather than hold the story.
      console.warn("[rangmanch] clef skipped:", err instanceof Error ? err.message : err);
      return Response.json({ ok: true });
    }
  });
}
