import { z } from "zod";
import { LangSchema, SlotSchema, VerdictSchema } from "@/lib/contracts";
import { buildStory, isFixtureId } from "@/fixtures/stories";
import { context, readJson, reject, sleep } from "@/server/mock";

const Body = z.object({
  storyId: z.string(),
  language: LangSchema.nullable(),
  part: SlotSchema,
  /** Needed for endings: which answer they follow. */
  verdict: VerdictSchema.optional(),
});

export async function POST(req: Request) {
  const { sims } = context(req);
  const body = Body.safeParse(await readJson(req));
  if (!body.success) return reject(422, body.error.issues[0]?.path.join("."));
  const { storyId, language, part, verdict } = body.data;
  if (!isFixtureId(storyId)) return reject(422, "storyId");
  // Endings are only handed over once an answer exists, so they cannot leak.
  const ending = part.startsWith("ending");
  if (ending && !verdict) return reject(422, "verdict");
  await sleep(sims.has("slow-scene") && part === "scene-2" ? 19_000 : 350);
  const all = Object.values(buildStory(storyId, language ?? undefined).scenes).filter((s) => s.slot === part);
  if (!ending) return Response.json({ scenes: all });
  return Response.json({ scenes: all.filter((s) => s.id.startsWith(verdict as string)) });
}
