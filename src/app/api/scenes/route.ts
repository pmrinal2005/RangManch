import { z } from "zod";
import { LangSchema, SlotSchema } from "@/lib/contracts";
import { buildStory, fixtureInfo, isFixtureId } from "@/fixtures/stories";
import { context, readJson, reject, sleep } from "@/server/mock";

const Body = z.object({
  storyId: z.string(),
  language: LangSchema.nullable(),
  part: SlotSchema,
  option: z.enum(["a", "b"]).optional(),
});

export async function POST(req: Request) {
  const { sims } = context(req);
  const body = Body.safeParse(await readJson(req));
  if (!body.success) return reject(422, body.error.issues[0]?.path.join("."));
  const { storyId, language, part, option } = body.data;
  if (!isFixtureId(storyId)) return reject(422, "storyId");
  // Endings are only handed over once an answer exists, so they cannot leak.
  const ending = part.startsWith("ending");
  if (ending && !option) return reject(422, "option");
  await sleep(sims.has("slow-scene") && part === "scene-2" ? 19_000 : 350);
  const all = Object.values(buildStory(storyId, language ?? undefined).scenes).filter((s) => s.slot === part);
  if (!ending) return Response.json({ scenes: all });
  const kind = fixtureInfo(storyId).safe === option ? "safe" : "unsafe";
  return Response.json({ scenes: all.filter((s) => s.id.startsWith(kind)) });
}
