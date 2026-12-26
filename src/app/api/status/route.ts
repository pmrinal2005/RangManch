import type { Status } from "@/lib/contracts";
import { context, DAILY_STORIES, readRemaining } from "@/server/mock";

export async function POST(req: Request) {
  const { sims } = context(req);
  const remainingStories = sims.has("402") ? 0 : await readRemaining();
  // List a product here only once it is really wired in, for example { voice: "Product name" }.
  const body: Status = { remainingStories, storiesPerDay: DAILY_STORIES, products: {}, sample: true };
  return Response.json(body);
}
