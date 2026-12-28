import { z } from "zod";
import { isAspect, isLength, LENGTH_PLAN } from "@/lib/format";
import { LANG_CODES, type BriefResponse, type Lang } from "@/lib/contracts";
import { POST as sample } from "@/server/sample/brief";
import { formBody, Invalid, route } from "@/server/route";
import { chatJson, decide, dictate, STORY_MODEL } from "@/server/sarvam";
import { createSession, newStoryId, reserveCredits, reserveStory, storiesLeft, QuotaExhausted } from "@/server/store";
import { LANG_NAMES, type Session } from "@/server/story";

export const maxDuration = 60;
type Body = z.input<typeof BriefResponse>;
const MAX_AUDIO = 4 * 1024 * 1024;
const isLang = (v: string): v is Lang => (LANG_CODES as readonly string[]).includes(v);

export function POST(req: Request) {
  return route(req, sample, async (r, key) => {
    const form = await formBody(r);
    let idea = String(form.get("text") ?? "").trim().slice(0, 500);
    const audio = form.get("audio");
    const spokenClip = audio instanceof Blob && audio.size > 0 ? audio : null;
    if (!idea && !spokenClip) throw new Invalid("text");
    if (spokenClip && spokenClip.size > MAX_AUDIO) throw new Invalid("audio");
    if (!key.own && (await storiesLeft(r)) <= 0) throw new QuotaExhausted();

    let heardLang = "";
    if (spokenClip) {
      await reserveCredits(key.own, 0.25);
      const heard = await dictate(key, spokenClip);
      idea = heard.text.slice(0, 500);
      const code = (heard.language ?? "").split("-")[0];
      heardLang = code === "od" ? "or" : code;
      if (idea.length < 2) return Response.json({ status: "unheard" } satisfies Body);
    }

    // Suitability (and the language of typed text) before any story credits.
    await reserveCredits(key.own, 0.01);
    const answers = await decide(key, "sarvam-prism", idea, {
      suitable: {
        type: "noul",
        instructions:
          "Is this a suitable idea for an animated story shown to children, families and workers? Ordinary story ideas are suitable, including folk tales, fairy tales and fables with hunters, wild animals or mild peril, and workplace hazards, health lessons and everyday dangers taught safely. Not suitable: sexual content, graphic violence or gore, self-harm, hate, or instructions for causing harm.",
      },
      language: {
        type: "choice",
        instructions: "Which language is this text in? Romanised Indian languages count as that language.",
        criteria: Object.fromEntries(LANG_CODES.map((c) => [c, LANG_NAMES[c]])),
      },
    });
    if ((answers.suitable?.noul ?? 0) < 0.5) return Response.json({ status: "unsuitable" } satisfies Body);
    const guess = answers.language?.choice ?? "en";
    const language: Lang = isLang(heardLang) ? heardLang : isLang(guess) ? guess : "en";

    await reserveCredits(key.own, 0.03);
    const head = z.object({ title: z.string().min(1), brief: z.string().min(1) }).parse(
      await chatJson(key, {
        model: STORY_MODEL,
        name: "brief",
        system: `You name a short storybook. Write a title (at most 6 words) and a one-sentence brief (at most 25 words) of the user's idea, both written in ${LANG_NAMES[language]}. Do not add facts.`,
        user: idea,
        schema: { type: "object", additionalProperties: false, required: ["title", "brief"], properties: { title: { type: "string" }, brief: { type: "string" } } },
        maxTokens: 300,
        format: "object",
      }),
    );

    const remainingStories = await reserveStory(r, key.own);
    const storyId = newStoryId();
    const aspect = form.get("aspect");
    const length = form.get("length");
    const session: Session = {
      mode: "open",
      idea,
      language,
      title: head.title.slice(0, 80),
      brief: head.brief.slice(0, 240),
      aspect: isAspect(aspect) ? aspect : "9:16",
      length: isLength(length) ? length : "short",
    };
    await createSession(storyId, session);
    return Response.json({ status: "ok", storyId, language, title: session.title, brief: session.brief, remainingStories, sample: false, chapters: LENGTH_PLAN[session.length!].chapters } satisfies Body);
  }, { creates: true });
}
