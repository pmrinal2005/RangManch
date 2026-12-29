import { viewOf } from "@/server/acts";
import { VerdictSchema, type Answer } from "@/lib/contracts";
import { hasWords } from "@/server/branch";
import { judgeAnswer } from "@/server/judge";
import { POST as sample } from "@/server/sample/answer";
import { formBody, Invalid, route } from "@/server/route";
import { transcribeToEnglish } from "@/server/sarvam";
import { getSession, patchSession, reserveCredits } from "@/server/store";
import type { Session } from "@/server/story";

export const maxDuration = 45;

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
    // Longer stories: judge against the question of the chapter being played.
    const code = String(form.get("chapter") ?? "");
    const view = viewOf(session, code);
    const q = view.spine!.question;
    await reserveCredits(key.own, 0.25);
    const names = view.spine!.entities.flatMap((e) => [e.nameLocal, e.nameEn]);
    const transcript = await transcribeToEnglish(key, audio, names);
    // Seen live: two seconds of silence came back as a character's name, borrowed from the hints.
    const bare = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "");
    const heard = names.some((n) => bare(n) === bare(transcript)) ? "" : transcript;
    if (!hasWords(heard)) return Response.json({ verdict: "unclear", heardEnglish: null } satisfies Answer);

    await reserveCredits(key.own, 0.01);
    const judged = await judgeAnswer(key, q, heard);
    const verdict = judged === "safe" || judged === "unsafe" ? judged : "unclear";
    if (verdict !== "unclear") await patchSession(storyId, { verdict });
    return Response.json({ verdict, heardEnglish: heard.slice(0, 300) } satisfies Answer);
  });
}
