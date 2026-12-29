/** Green Room: one character answers, knowing the run and only their own whispers. */
import { z } from "zod";
import { LangSchema } from "@/lib/contracts";
import { ask, assist, SAFE_STYLE } from "@/server/assist";
import { jsonBody } from "@/server/route";
import { STOP_LINE } from "@/server/drillScript";
import { decide } from "@/server/sarvam";
import { reserveCredits } from "@/server/store";
import { LANG_NAMES } from "@/server/story";

export const maxDuration = 45;

const Body = z.object({
  language: LangSchema,
  mode: z.enum(["open", "drill"]),
  character: z.object({ name: z.string().max(60), role: z.string().max(80) }),
  context: z.string().max(7000),
  secrets: z.array(z.string().max(200)).max(12),
  rules: z.array(z.string().max(600)).max(12),
  missed: z.string().max(600).optional(),
  history: z.array(z.object({ from: z.enum(["me", "them"]), text: z.string().max(500) })).max(16),
  message: z.string().trim().min(1).max(400),
});
const Out = z.object({ reply: z.string().min(1), prompts: z.array(z.string()).catch([]) });

export function POST(req: Request) {
  return assist(req, async (r, key) => {
    const b = await jsonBody(r, Body);
    const drill = b.mode === "drill";
    const system = `You are ${b.character.name} (${b.character.role}), backstage in the green room after playing your part, talking one to one with the listener. Stay in character: warm, expressive, spoken aloud. 1 to 3 short sentences, under 260 characters.
Only use what happened in this run (below). Never invent plot events. ${b.secrets.length ? `Private whispers the listener gave ONLY to you: ${b.secrets.map((s) => JSON.stringify(s)).join("; ")}.` : "Nobody whispered anything to you. You know of no secret notes; if asked, say so."}
${
  drill
    ? `This was a safety drill. The ONLY rules that exist are:\n${b.rules.map((x, i) => `${i + 1}. ${x}`).join("\n")}\n${b.missed ? `The listener missed or hesitated on: ${JSON.stringify(b.missed)}. Coach them on it concretely and kindly.\n` : ""}Never invent, change or add a rule. Never praise a wrong or "I don't know" answer; correct it gently and let them try again. A real-life example must simply follow the rule as written.`
    : ""
}
LANGUAGE: reply in ${LANG_NAMES[b.language]}, but mirror the listener's own language or code-mix (for example Hinglish) when they use one.
"prompts": 2 or 3 very short follow-ups the listener might say next, in the same language.
${SAFE_STYLE}`;
    const user = `${b.context}\n\nConversation:\n${b.history.map((h) => `${h.from === "me" ? "Listener" : b.character.name}: ${h.text}`).join("\n")}\nListener: ${b.message}`;
    const out = await ask(key, "backstage", Out, system, user, { maxTokens: 500, check: (v) => (v.reply.length > 420 ? "reply too long" : null) });
    let reply = out.reply.trim();
    if (drill && b.rules.length) {
      // Coaching stays anchored to the page: a doubtful reply becomes the rule itself.
      let bad = true;
      try {
        await reserveCredits(key.own, 0.01);
        const a = await decide(key, "sarvam-prism", { rules: b.rules, listener_said: b.message, reply }, {
          bad: { type: "noul", instructions: "Does the reply invent or change a rule, contradict the rules, or praise an answer that is wrong or 'I don't know'?" },
        });
        bad = (a.bad?.noul ?? 1) > 0.5;
      } catch {
        bad = true;
      }
      if (bad) reply = `${STOP_LINE[b.language]} “${b.missed || b.rules[0]}”`;
    }
    return Response.json({ reply, prompts: out.prompts.slice(0, 3).map((p) => p.slice(0, 80)) });
  });
}
