/**
 * The listener's own twist.
 *   action=hear   Saaras v4 writes down what was said, for them to confirm.
 *   action=guess  Clef names an unlabelled drawing.
 *   action=write  the story takes the twist up.
 * No audio or picture is stored.
 */
import { LangSchema } from "@/lib/contracts";
import { CODE_PATTERN } from "@/lib/story/branch";
import { viewOf } from "@/server/acts";
import { formBody, Invalid, route } from "@/server/route";
import { decide, transcribe, translate } from "@/server/sarvam";
import { getSession, reserveCredits } from "@/server/store";
import type { Session } from "@/server/story";
import { writeTwist } from "@/server/twist";

export const maxDuration = 60;

const THINGS = ["umbrella", "boat", "bridge", "ladder", "crown", "mask", "hat", "rope", "key", "lamp", "fish", "bird", "flower", "tree", "star", "kite", "balloon", "house", "cart", "something else"];

/** Without a key there is no writer; the browser does not offer twists for samples. */
const sample = async () => Response.json({ field: "storyId" }, { status: 422 });

export function POST(req: Request) {
  return route(req, sample, async (r, key) => {
    const form = await formBody(r);
    const storyId = String(form.get("storyId") ?? "");
    const road = String(form.get("road") ?? "");
    const lang = LangSchema.safeParse(form.get("language"));
    if (!lang.success) throw new Invalid("language");
    if (!CODE_PATTERN.test(road)) throw new Invalid("road");
    const session = await getSession<Session>(storyId);
    if (!session?.spine) throw new Invalid("storyId");
    const action = String(form.get("action") ?? "");

    if (action === "hear") {
      const audio = form.get("audio");
      if (!(audio instanceof Blob) || !audio.size || audio.size > 4 * 1024 * 1024) throw new Invalid("audio");
      await reserveCredits(key.own, 0.25);
      const names = viewOf(session, road).spine!.entities.flatMap((e) => [e.nameLocal, e.nameEn]);
      const text = (await transcribe(key, audio, lang.data, names)).slice(0, 240);
      // A cough or a single letter is not a twist.
      const real = text.replace(/[\s\p{P}]/gu, "").length >= 3;
      return Response.json({ text: real ? text : "" });
    }

    if (action === "bridge") {
      // Co-op recap: the last turn's choice, in the next player's language.
      const text = String(form.get("text") ?? "").slice(0, 240);
      const from = LangSchema.safeParse(form.get("from"));
      if (!text || !from.success) throw new Invalid("text");
      if (from.data === lang.data) return Response.json({ text });
      await reserveCredits(key.own, Math.max(0.01, (text.length * 2) / 1000));
      return Response.json({ text: (await translate(key, text, from.data, lang.data)).slice(0, 300) });
    }

    if (action === "guess") {
      const image = form.get("image");
      if (!(image instanceof Blob) || !image.size || image.size > 1024 * 1024) throw new Invalid("image");
      try {
        await reserveCredits(key.own, 0.05);
        const png = `data:image/png;base64,${Buffer.from(await image.arrayBuffer()).toString("base64")}`;
        const answers = await decide(key, "clef", "A simple drawing made by a child.", { what: { type: "choice", instructions: "What is drawn?", criteria: Object.fromEntries(THINGS.map((t, i) => [`o${i}`, t])) } }, [png]);
        const pick = answers.what?.choice ?? "";
        const name = THINGS[Number(pick.slice(1))];
        const sure = (answers.what?.probabilities?.[pick] ?? 0) >= 0.45;
        return Response.json({ text: sure && name !== "something else" ? name : "" });
      } catch {
        return Response.json({ text: "" });
      }
    }

    if (action !== "write") throw new Invalid("action");
    const twist = String(form.get("text") ?? "").replace(/\s+/g, " ").trim().slice(0, 240);
    const drawn = form.get("drawing");
    const drawing = typeof drawn === "string" ? drawn.replace(/\s+/g, " ").trim().slice(0, 40) : null;
    if (twist.length < 3 && drawing === null) throw new Invalid("text");
    const out = await writeTwist(key, storyId, session, { road, twist, drawing, lang: lang.data });
    return Response.json(out ?? { status: "unsuitable" });
  });
}
