import { VerdictSchema, type Answer } from "@/lib/contracts";
import { POST as sample } from "@/server/sample/answer";
import { formBody, Invalid, route } from "@/server/route";
import { decide, transcribeToEnglish } from "@/server/sarvam";
import { getSession, patchSession, reserveCredits } from "@/server/store";
import type { Session } from "@/server/story";

export const maxDuration = 45;
const THRESHOLD = 0.8;

/** The verdict is decided here and nowhere else. No audio is stored. */
export function POST(req: Request) {
  return route(req, sample, async (r, key) => {
    const form = await formBody(r);
    const storyId = String(form.get("storyId") ?? "");
    const session = await getSession<Session>(storyId);
    if (!session?.spine) throw new Invalid("storyId");

    const choice = VerdictSchema.safeParse(form.get("choice"));
    if (choice.success) {
      await patchSession(storyId, { verdict: choice.data });
      return Response.json({ verdict: choice.data, heardEnglish: null } satisfies Answer);
    }
    const audio = form.get("audio");
    if (!(audio instanceof Blob) || !audio.size || audio.size > 4 * 1024 * 1024) throw new Invalid("audio");
    const q = session.spine.question;
    await reserveCredits(key.own, 0.25);
    const heard = await transcribeToEnglish(key, audio, session.spine.entities.flatMap((e) => [e.nameLocal, e.nameEn]));
    if (!heard) return Response.json({ verdict: "unclear", heardEnglish: null } satisfies Answer);

    await reserveCredits(key.own, 0.01);
    const answers = await decide(
      key,
      "sarvam-prism",
      { questionEn: q.questionEn, ruleEn: q.ruleEn, safeButton: q.safeLabel, unsafeButton: q.unsafeLabel, answerEn: heard },
      {
        branch: {
          type: "choice",
          instructions: "Judge what answerEn says to do, against questionEn and ruleEn. Read negations carefully: 'I will NOT switch it on' is the opposite of switching it on.",
          criteria: {
            safe: "The answer proposes an action that follows ruleEn.",
            unsafe: "The answer proposes an action that breaks ruleEn.",
            unclear: "The answer is off topic, undecided, or does not say what to do.",
          },
        },
      },
    );
    const top = answers.branch?.choice;
    const sure = (answers.branch?.probabilities?.[top ?? ""] ?? 0) >= THRESHOLD;
    const verdict = sure && (top === "safe" || top === "unsafe") ? top : "unclear";
    if (verdict !== "unclear") await patchSession(storyId, { verdict });
    return Response.json({ verdict, heardEnglish: heard.slice(0, 300) } satisfies Answer);
  });
}
