/**
 * Speaks one short companion line (Green Room, Addaa, whispered beats) with the
 * same voice the story gave the character. A chosen voice must be in the catalog.
 */
import { z } from "zod";
import { roleOf } from "@/fixtures/cast";
import { buildStory, isFixtureId } from "@/fixtures/stories";
import { LangSchema, type Lang } from "@/lib/contracts";
import { allEntities } from "@/server/acts";
import { assist } from "@/server/assist";
import { jsonBody } from "@/server/route";
import { speak } from "@/server/sarvam";
import { getSession, reserveCredits } from "@/server/store";
import type { Session } from "@/server/story";
import { castVoice, VOICES } from "@/server/voices";

export const maxDuration = 30;

const Body = z.object({
  language: LangSchema,
  text: z.string().trim().min(1).max(480),
  who: z.string().max(60).default("narrator"),
  /** Not sent for showcases, so route() treats them like any other request. */
  storyId: z.string().max(60).optional(),
  showcase: z.string().max(60).optional(),
  voice: z.string().max(60).optional(),
  cast: z.array(z.string().max(60)).max(30).default([]),
});

const catalog = (lang: Lang) => {
  const v = VOICES[lang];
  return [v.narrator, ...v.female, ...v.male, ...(v.child ?? [])];
};

/** A showcase keeps the voice its recordings were made with. */
function showcaseVoice(id: string, who: string, lang: Lang): string | null {
  if (!isFixtureId(id)) return null;
  const line = Object.values(buildStory(id, lang).scenes).flatMap((s) => s.lines).find((l) => l.who === who);
  const role = line ? roleOf(id, line.id) : null;
  if (!role) return null;
  const set = VOICES[lang];
  return role === "N" ? set.narrator : role === "M" ? set.male[0] : set.female[0];
}

export function POST(req: Request) {
  return assist(req, async (r, key) => {
    const b = await jsonBody(r, Body);
    let speaker = b.voice && catalog(b.language).includes(b.voice) ? b.voice : "";
    let style: { pace?: number; pitch?: number } = {};
    if (!speaker && b.showcase) speaker = showcaseVoice(b.showcase, b.who, b.language) ?? "";
    if (!speaker) {
      const session = b.storyId ? await getSession<Session>(b.storyId).catch(() => null) : null;
      const cast = session?.spine ? allEntities(session) : b.cast.map((id) => ({ id }));
      const c = castVoice(b.language, b.who, cast);
      speaker = c.speaker;
      style = { pace: c.pace, pitch: c.pitch };
    }
    await reserveCredits(key.own, (b.text.length * 2) / 1000);
    return Response.json({ audioBase64: await speak(key, b.text, b.language, speaker, style) });
  });
}
