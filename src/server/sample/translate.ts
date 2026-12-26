import { z } from "zod";
import { LangSchema } from "@/lib/contracts";
import { buildStory, isFixtureId } from "@/fixtures/stories";
import { context, readJson, reject, sleep } from "@/server/mock";

const Body = z.object({ storyId: z.string(), language: LangSchema, sceneIds: z.array(z.string()).max(12) });

export async function POST(req: Request) {
  const { sims } = context(req);
  const body = Body.safeParse(await readJson(req));
  if (!body.success) return reject(422, body.error.issues[0]?.path.join("."));
  const { storyId, language, sceneIds } = body.data;
  if (!isFixtureId(storyId)) return reject(422, "storyId");
  if (sims.has("translate")) return reject(503);
  await sleep(900);
  const { story, scenes } = buildStory(storyId, language);
  return Response.json({ story, scenes: sceneIds.map((id) => scenes[id]).filter(Boolean) });
}
