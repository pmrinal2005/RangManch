import { z } from "zod";
import { LangSchema } from "@/lib/contracts";
import { POST as sample } from "@/server/sample/translate";
import { Invalid, jsonBody, route } from "@/server/route";
import { getSession } from "@/server/store";
import { semanticScenes, stringsIn, toScene, toStory, type Session } from "@/server/story";

export const maxDuration = 60;
const Body = z.object({ storyId: z.string().max(60), language: LangSchema, sceneIds: z.array(z.string().max(20)).max(12) });

export function POST(req: Request) {
  return route(req, sample, async (r, key) => {
    const { storyId, language, sceneIds } = await jsonBody(r, Body);
    const session = await getSession<Session>(storyId);
    if (!session?.spine) throw new Invalid("storyId");
    const have = semanticScenes(session);
    const ids = sceneIds.filter((id) => id === "q" || have[id]);
    const strings = await stringsIn(key, storyId, session, language);
    return Response.json({ story: toStory(storyId, session, language, strings), scenes: ids.map((id) => toScene(session, id, strings)) });
  });
}
