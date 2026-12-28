import { z } from "zod";
import { ASPECT_IDS } from "@/lib/format";
import { LangSchema } from "@/lib/contracts";
import { POST as sample } from "@/server/sample/spine";
import { Invalid, jsonBody, route } from "@/server/route";
import { getSession, patchSession, reserveStory } from "@/server/store";
import { checkAgainstSource, checkPlanAgainstSource, makeSpine, stringsIn, toStory, type Session } from "@/server/story";

export const maxDuration = 60;
const Body = z.object({ storyId: z.string().max(60), language: LangSchema.nullable(), ruleIds: z.array(z.string()).max(12).optional(), aspect: z.enum(ASPECT_IDS).optional() });

export function POST(req: Request) {
  return route(req, sample, async (r, key) => {
    const { storyId, language, ruleIds, aspect } = await jsonBody(r, Body);
    const session = await getSession<Session>(storyId);
    if (!session) throw new Invalid("storyId");
    if (!session.spine) {
      // A drill picks its canvas here: the page was read before the setup screen.
      if (session.extraction && aspect) {
        session.aspect = aspect;
        await patchSession(storyId, { aspect });
      }
      // A drill is counted as a story when it is made, not when the page is read.
      if (session.extraction) {
        if (ruleIds?.length) session.extraction.rules = session.extraction.rules.filter((x) => ruleIds.includes(x.id));
        await reserveStory(r, key.own);
      }
      const spine = await makeSpine(key, session);
      if (session.mode === "drill") {
        await checkAgainstSource(key, session, [spine.scene1]);
        await checkPlanAgainstSource(key, session, spine);
      }
      session.spine = spine;
      await patchSession(storyId, { spine, extraction: session.extraction });
    }
    const lang = language ?? session.language;
    const strings = await stringsIn(key, storyId, session, lang);
    return Response.json({ story: toStory(storyId, session, lang, strings) });
  });
}
