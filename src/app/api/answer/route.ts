import { VerdictSchema, type Answer } from "@/lib/contracts";
import { buildStory, isFixtureId } from "@/fixtures/stories";
import { context, readForm, reject, sleep } from "@/server/mock";

/** The verdict is decided here and nowhere else. The client only plays the result. */
export async function POST(req: Request) {
  const { fixture, sims } = context(req);
  const form = await readForm(req);
  const storyId = form?.get("storyId");
  if (!isFixtureId(storyId)) return reject(422, "storyId");
  await sleep(700);
  const choice = VerdictSchema.safeParse(form?.get("choice"));
  if (choice.success) return Response.json({ verdict: choice.data, heardEnglish: null } satisfies Answer);
  const audio = form?.get("audio");
  if (!(audio instanceof Blob) || !audio.size) return reject(422, "audio");
  // Nothing here can understand speech, so a spoken answer is honestly
  // "unclear" and the buttons take over. ?fixture= plays a rehearsed reply.
  if (!fixture || sims.has("unclear")) return Response.json({ verdict: "unclear", heardEnglish: null } satisfies Answer);
  const verdict = sims.has("say-unsafe") ? "unsafe" : "safe";
  const { question } = buildStory(storyId, "en").story;
  return Response.json({ verdict, heardEnglish: verdict === "safe" ? question.safeLabel : question.unsafeLabel } satisfies Answer);
}
