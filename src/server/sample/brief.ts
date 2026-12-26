import type { z } from "zod";
import type { BriefResponse } from "@/lib/contracts";
import { buildStory, matchFixture } from "@/fixtures/stories";
import { context, readForm, readRemaining, reject, sleep, spendStory } from "@/server/mock";

const UNSUITABLE = /\b(gun|kill|murder|blood|bomb|suicide|nude|sex)\w*\b/i;
const MAX_AUDIO = 4 * 1024 * 1024;

export async function POST(req: Request) {
  const { fixture, sims, attempt } = context(req);
  if (sims.has("429") && attempt < 1) return reject(429, undefined, { "Retry-After": "3" });
  if (sims.has("503") && attempt < 1) return reject(503);
  if (sims.has("503-hard")) return reject(503);
  if (sims.has("402")) return reject(402);
  if (sims.has("422")) return reject(422, "text");
  const form = await readForm(req);
  const text = String(form?.get("text") ?? "").trim().slice(0, 500);
  const hint = String(form?.get("hint") ?? "").trim().slice(0, 120);
  const audio = form?.get("audio");
  const hasAudio = audio instanceof Blob && audio.size > 0;
  if (!text && !hasAudio) return reject(422, "text");
  if (hasAudio && audio.size > MAX_AUDIO) return reject(422, "audio");
  type Body = z.input<typeof BriefResponse>;
  if (sims.has("unsuitable") || UNSUITABLE.test(text)) return Response.json({ status: "unsuitable" } satisfies Body);
  // No key: say so. A sample must never pass itself off as the visitor's story.
  // Rehearsals (?sim=) still play one.
  if (!fixture && !sims.size) return Response.json({ status: "nokey" } satisfies Body);
  await sleep(650);
  if (!fixture && (await readRemaining()) <= 0) return reject(402);

  // Audio cannot be understood here. The client is told a sample stands in.
  const match = fixture ?? matchFixture(text || hint, "open") ?? "peacock";
  const { story } = buildStory(match);
  const remainingStories = fixture ? await readRemaining() : await spendStory();
  const body: Body = { status: "ok", storyId: story.id, language: story.language, title: story.title, brief: story.brief, remainingStories, sample: !fixture };
  return Response.json(body);
}
