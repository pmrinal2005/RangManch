import { z } from "zod";
import { FIXTURE_ASSETS } from "@/fixtures/assets";
import { context, readJson, reject, sleep } from "@/server/mock";

const Body = z.object({ storyId: z.string(), assetId: z.string(), repair: z.boolean().default(false) });

export async function POST(req: Request) {
  const { sims } = context(req);
  const body = Body.safeParse(await readJson(req));
  if (!body.success) return reject(422, body.error.issues[0]?.path.join("."));
  const { assetId, repair } = body.data;
  const asset = FIXTURE_ASSETS[assetId];
  if (!asset) return reject(422, "assetId");
  const hero = ["peacock", "elephant", "crow"].includes(assetId);
  if (sims.has("asset") && hero) return Response.json({ asset: { id: assetId, parts: "broken" } });
  if (sims.has("asset-once") && hero && !repair) return Response.json({ asset: { id: assetId, parts: "broken" } });
  if (sims.has("slow-hero") && hero) await sleep(14_000);
  // Bigger drawings take longer, as they would for real.
  await sleep(500 + Math.min(1100, asset.parts.length * 45));
  return Response.json({ asset });
}
