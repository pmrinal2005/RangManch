import { z } from "zod";
import { LangSchema } from "@/lib/contracts";
import { buildStory, isFixtureId } from "@/fixtures/stories";
import { context, readJson, reject, sleep } from "@/server/mock";

const Body = z.object({ storyId: z.string(), language: LangSchema.nullable(), ruleIds: z.array(z.string()).optional() });

export async function POST(req: Request) {
  const { sims } = context(req);
  const body = Body.safeParse(await readJson(req));
  if (!body.success) return reject(422, body.error.issues[0]?.path.join("."));
  if (!isFixtureId(body.data.storyId)) return reject(422, "storyId");
  if (sims.has("spine")) return reject(503);
  await sleep(600);
  return Response.json({ story: buildStory(body.data.storyId, body.data.language ?? undefined).story });
}
