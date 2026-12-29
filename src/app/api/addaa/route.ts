/** Chai-Table Addaa: one short turn at a time, so the listener can jump in between any two. */
import { z } from "zod";
import { LangSchema } from "@/lib/contracts";
import { ask, assist, SAFE_STYLE } from "@/server/assist";
import { jsonBody } from "@/server/route";
import { LANG_NAMES } from "@/server/story";

export const maxDuration = 45;

const Body = z.object({
  language: LangSchema,
  context: z.string().max(7000),
  topic: z.string().max(200),
  friends: z.array(z.object({ name: z.string().max(30), vibe: z.string().max(60), talk: z.string().max(80) })).min(2).max(3),
  history: z.array(z.object({ name: z.string().max(30), text: z.string().max(500) })).max(14),
  speaker: z.string().max(30).optional(),
  userSaid: z.string().max(300).optional(),
});
const Out = z.object({ speaker: z.string(), text: z.string().min(1) });

export function POST(req: Request) {
  return assist(req, async (r, key) => {
    const b = await jsonBody(r, Body);
    const names = b.friends.map((f) => f.name);
    const forced = b.speaker && names.includes(b.speaker) ? b.speaker : undefined;
    const system = `You write the next single turn of a cosy chai-table chat (addaa) among friends who just watched a story with the listener, "You".
Friends:\n${b.friends.map((f) => `- ${f.name}: ${f.vibe}. Speaks ${f.talk || LANG_NAMES[b.language]}.`).join("\n")}
One short spoken remark, 1 or 2 sentences, under 200 characters. React to the previous line: agree, tease or push back, sometimes addressing a friend by name. No lectures, no narration, no stage directions, no name prefix in "text".
Stay grounded in the story facts below. Secrets marked "revealed whisper" may be gossiped about.
${b.userSaid ? `The listener just jumped in. Respond DIRECTLY to their actual point${forced ? "" : ", speaking as the friend it most concerns"}.` : ""}
"speaker" is ${forced ? `exactly "${forced}"` : `one of ${names.join(", ")}`}.
${SAFE_STYLE}`;
    const user = `${b.context}\n\nTopic: ${b.topic}\nChat so far:\n${b.history.map((h) => `${h.name}: ${h.text}`).join("\n") || "(just sat down)"}${b.userSaid ? `\nYou (listener): ${b.userSaid}` : ""}`;
    const out = await ask(key, "addaa", Out, system, user, { maxTokens: 350, temperature: 0.8, check: (v) => (v.text.length > 320 ? "text too long" : null) });
    const speaker = forced ?? names.find((n) => n.toLowerCase() === out.speaker.trim().toLowerCase()) ?? names[b.history.length % names.length];
    return Response.json({ speaker, text: out.text.trim() });
  });
}
