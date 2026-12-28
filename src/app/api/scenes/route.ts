import { after } from "next/server";
import { z } from "zod";
import { LangSchema, SlotSchema, VerdictSchema } from "@/lib/contracts";
import { POST as sample } from "@/server/sample/scenes";
import { Invalid, jsonBody, route } from "@/server/route";
import { getSession } from "@/server/store";
import { endingScenes, middleScenes, stringsIn, toScene, type Session } from "@/server/story";

export const maxDuration = 60;
const Body = z.object({ storyId: z.string().max(60), language: LangSchema.nullable(), part: SlotSchema, verdict: VerdictSchema.optional() });

export function POST(req: Request) {
  return route(req, sample, async (r, key) => {
    const { storyId, language, part, verdict } = await jsonBody(r, Body);
    const session = await getSession<Session & { verdict?: string }>(storyId);
    if (!session?.spine) throw new Invalid("storyId");
    const lang = language ?? session.language;
    let sceneId: string;
    if (part.startsWith("ending")) {
      // Endings are only handed over once an answer exists, so they cannot leak.
      if (!verdict) throw new Invalid("verdict");
      if (!session.verdict) throw new Invalid("verdict");
      if (!session.middle) session.middle = await middleScenes(key, storyId, session);
      session.endings = await endingScenes(key, storyId, session);
      sceneId = `${verdict}${part.slice(-1)}`;
    } else if (part === "scene-1") {
      sceneId = "s1";
      // B1 and B2 start now, in parallel; both follow only the frozen spine.
      // A longer story writes its endings only after the last choice.
      const short = (session.length ?? "short") === "short";
      after(() => Promise.allSettled([middleScenes(key, storyId, session), ...(short ? [endingScenes(key, storyId, session)] : [])]));
    } else {
      session.middle = await middleScenes(key, storyId, session);
      sceneId = part === "question" ? "q" : `s${part.slice(-1)}`;
    }
    const prefix = sceneId === "q" ? ["q", "re"] : [sceneId];
    const strings = await stringsIn(key, storyId, session, lang, (k) => prefix.some((p) => k.startsWith(p)));
    return Response.json({ scenes: [toScene(session, sceneId, strings)] });
  });
}
