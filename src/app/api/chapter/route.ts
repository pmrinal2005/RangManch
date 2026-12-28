/**
 * What follows a choice in a longer story: the next chapter, or, after the last
 * choice, the two ending scenes. Short stories never come here.
 */
import { z } from "zod";
import { LENGTH_PLAN, MAX_CHAPTERS } from "@/lib/format";
import { LangSchema, VerdictSchema } from "@/lib/contracts";
import { historyOf, inChapter, storyInChapter, viewOf } from "@/server/acts";
import { Invalid, jsonBody, route } from "@/server/route";
import { getSession } from "@/server/store";
import { endingScenes, stringsIn, toScene, toStory, writeChapter, type Session } from "@/server/story";
import { verdictOfStep } from "@/lib/story/branch";

export const maxDuration = 60;
/** A step is a preset choice, or the letter of a listener's own twist (see lib/story/branch). */
const Step = z.union([VerdictSchema, z.string().regex(/^[a-su]$/)]);
const Body = z.object({ storyId: z.string().max(60), language: LangSchema.nullable(), trail: z.array(Step).min(1).max(MAX_CHAPTERS) });

/** Without a key there is no writer, and samples have only one choice. */
const sample = async () => Response.json({ field: "storyId" }, { status: 422 });

export function POST(req: Request) {
  return route(req, sample, async (r, key) => {
    const { storyId, language, trail } = await jsonBody(r, Body);
    const session = await getSession<Session>(storyId);
    if (!session?.spine) throw new Invalid("storyId");
    const total = LENGTH_PLAN[session.length ?? "short"].chapters;
    if (total < 2 || trail.length > total) throw new Invalid("trail");
    const lang = language ?? session.language;
    const last = trail.length === total;
    const road = trail.map((t) => (t === "safe" || t === "unsafe" ? t[0] : t)).join("");
    const code = last ? road.slice(0, -1) : road;
    const history = historyOf(session, code);

    if (!last) {
      const act = await writeChapter(key, storyId, session, code, history);
      (session as unknown as Record<string, unknown>)[`act:${code}`] = act;
    }
    const view = viewOf(session, code);
    let ids = ["s1", "s2", "s3", "q"];
    if (last) {
      const verdict = verdictOfStep(road[road.length - 1]);
      const q = view.spine!.question;
      view.endings = await endingScenes(key, storyId, view, `end:${code}`, `${history}\n\nThe final choice was "${verdict === "safe" ? q.safeLabel : q.unsafeLabel}". The "${verdict}" ending finishes the whole story.`);
      ids = [`${verdict}1`, `${verdict}2`];
    }
    const strings = await stringsIn(key, storyId, view, lang, undefined, `i18n:${code}`);
    return Response.json({
      story: storyInChapter(code, toStory(storyId, view, lang, strings)),
      scenes: ids.map((id) => inChapter(code, toScene(view, id, strings))),
    });
  });
}
