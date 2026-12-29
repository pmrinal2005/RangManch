import { z } from "zod";
import { makePainting } from "@/server/painted";
import { Invalid, jsonBody, route } from "@/server/route";
import { paintingOn } from "@/server/story";

export const maxDuration = 60;
const Body = z.object({ storyId: z.string().max(60), setting: z.string().regex(/^loc-[a-z0-9]{1,12}$/) });

/** Samples have no painted backdrops: their art is fixed and free. */
const sample = async () => Response.json({ field: "storyId" }, { status: 422 });

export function POST(req: Request) {
  return route(req, sample, async (r, key) => {
    const { storyId, setting } = await jsonBody(r, Body);
    if (!paintingOn()) throw new Invalid("backdrop:off");
    return Response.json({ painting: await makePainting(key, storyId, setting) });
  });
}
