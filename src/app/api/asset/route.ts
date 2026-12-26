import { z } from "zod";
import { POST as sample } from "@/server/sample/asset";
import { jsonBody, route } from "@/server/route";
import { makeAsset } from "@/server/draw";

export const maxDuration = 60;
const Body = z.object({ storyId: z.string().max(60), assetId: z.string().max(60), repair: z.boolean().default(false) });

export function POST(req: Request) {
  return route(req, sample, async (r, key) => {
    const { storyId, assetId, repair } = await jsonBody(r, Body);
    return Response.json({ asset: await makeAsset(key, storyId, assetId, repair) });
  });
}
