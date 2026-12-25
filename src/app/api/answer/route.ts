import type { Answer } from "@/lib/contracts";
import { buildStory, fixtureInfo, isFixtureId } from "@/fixtures/stories";
import { context, readForm, reject, sleep } from "@/server/mock";

export async function POST(req: Request) {
  const { fixture, sims } = context(req);
  const form = await readForm(req);
  const storyId = form?.get("storyId");
  if (!isFixtureId(storyId)) return reject(422, "storyId");
  const option = form?.get("option");
  const { safe } = fixtureInfo(storyId);
  await sleep(700);
  if (option === "a" || option === "b") {
    return Response.json({ verdict: option === safe ? "safe" : "unsafe", option, heardEnglish: null } satisfies Answer);
  }
  const audio = form?.get("audio");
  if (!(audio instanceof Blob) || !audio.size) return reject(422, "audio");
  // Nothing here can understand speech, so a spoken answer is honestly
  // "unclear" and the buttons take over. ?fixture= plays a rehearsed reply.
  if (!fixture || sims.has("unclear")) return Response.json({ verdict: "unclear", option: null, heardEnglish: null } satisfies Answer);
  const pick = sims.has("say-unsafe") ? (safe === "a" ? "b" : "a") : safe;
  const label = buildStory(storyId, "en").story.question.options.find((o) => o.id === pick)?.label ?? "";
  return Response.json({ verdict: pick === safe ? "safe" : "unsafe", option: pick, heardEnglish: label } satisfies Answer);
}
