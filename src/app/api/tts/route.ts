import { z } from "zod";
import { LangSchema } from "@/lib/contracts";
import { audioUrl, isFixtureId } from "@/fixtures/stories";
import { context, readJson, reject, sleep } from "@/server/mock";

const Body = z.object({
  storyId: z.string(),
  language: LangSchema,
  lineId: z.string().regex(/^[a-z0-9-]+$/i),
  text: z.string().min(1).max(240),
  speaker: z.string(),
});

export async function POST(req: Request) {
  const { sims } = context(req);
  const body = Body.safeParse(await readJson(req));
  if (!body.success) return reject(422, body.error.issues[0]?.path.join("."));
  const { storyId, language, lineId } = body.data;
  if (!isFixtureId(storyId)) return reject(422, "storyId");
  await sleep(220);
  const url = sims.has("voice") ? null : audioUrl(storyId, language, lineId);
  return Response.json({ lineId, mime: "audio/mpeg", ...(url ? { url } : {}) });
}
