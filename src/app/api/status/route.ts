import type { Status } from "@/lib/contracts";
import { POST as sample } from "@/server/sample/status";
import { route } from "@/server/route";
import { DRAW_MODEL } from "@/server/sarvam";
import { DAILY_STORIES, storiesLeft } from "@/server/store";

export const dynamic = "force-dynamic";

export function POST(req: Request) {
  return route(req, sample, async (r, key) => {
    const body: Status = {
      remainingStories: key.own ? DAILY_STORIES : await storiesLeft(r),
      storiesPerDay: DAILY_STORIES,
      products: {
        speak: "Sarvam Dictate",
        story: "Sarvam 105B Conversations",
        draw: `${DRAW_MODEL} + Clef`,
        voice: "Bulbul v4 Flash",
        answer: "Saaras v4 + Sarvam Prism",
        ending: "Sarvam 105B Conversations",
      },
      sample: false,
    };
    return Response.json(body);
  });
}
