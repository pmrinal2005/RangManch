import { z } from "zod";
import { LangSchema, type Scene } from "@/lib/contracts";
import { POST as sample } from "@/server/sample/translate";
import { inChapter, storyInChapter, viewOf } from "@/server/acts";
import { Invalid, jsonBody, route } from "@/server/route";
import { getSession } from "@/server/store";
import { semanticScenes, stringsIn, toScene, toStory, type Session } from "@/server/story";

export const maxDuration = 60;
const Code = z.string().regex(/^[su]{0,4}$/);
const Body = z.object({
  storyId: z.string().max(60),
  language: LangSchema,
  sceneIds: z.array(z.string().max(20)).max(80),
  /** Longer stories: the chapter on screen, and every chapter reached so far. */
  chapter: Code.optional(),
  chapters: z.array(Code).max(4).optional(),
});

export function POST(req: Request) {
  return route(req, sample, async (r, key) => {
    const { storyId, language, sceneIds, chapter = "", chapters = [] } = await jsonBody(r, Body);
    const session = await getSession<Session>(storyId);
    if (!session?.spine) throw new Invalid("storyId");
    const parsed = sceneIds.map((id) => {
      const m = /^p([su]{1,4})-(.+)$/.exec(id);
      return m ? { code: m[1], base: m[2] } : { code: "", base: id };
    });
    const scenes: Scene[] = [];
    const stories = new Map<string, ReturnType<typeof toStory>>();
    for (const code of new Set([chapter, ...chapters, ...parsed.map((p) => p.code)])) {
      const view = viewOf(session, code);
      const have = semanticScenes(view);
      const strings = await stringsIn(key, storyId, view, language, undefined, code ? `i18n:${code}` : "i18n");
      stories.set(code, storyInChapter(code, toStory(storyId, view, language, strings)));
      for (const p of parsed) {
        if (p.code === code && (p.base === "q" || have[p.base])) scenes.push(inChapter(code, toScene(view, p.base, strings)));
      }
    }
    return Response.json({ story: stories.get(chapter), scenes, chapters: chapters.map((c) => stories.get(c)) });
  });
}
