import { z } from "zod";
import { LangSchema } from "@/lib/contracts";
import { ask, SAFE_STYLE } from "@/server/assist";
import { vetLead } from "@/server/banter";
import { jsonBody, route } from "@/server/route";
import { decide } from "@/server/sarvam";
import { reserveCredits } from "@/server/store";
import { LANG_NAMES } from "@/server/story";

export const maxDuration = 45;

const Body = z.object({
  language: LangSchema,
  title: z.string().max(120),
  rules: z.array(z.object({ id: z.string().max(40), text: z.string().max(600) })).min(1).max(12),
  cast: z.array(z.object({ id: z.string().max(60), name: z.string().max(60) })).min(1).max(18),
});
const Out = z.object({ items: z.array(z.object({ ruleId: z.string(), who: z.string().catch(""), lead: z.string() })) });

/** Without a key the sample drill plays exactly as before: no intros, and nobody is asked for a key. */
const none = async () => Response.json({ items: [] });

export function POST(req: Request) {
  return route(req, none, async (r, key) => {
    const b = await jsonBody(r, Body);
    const out = await ask(
      key,
      "drill-wrap",
      Out,
      `You add warmth and gentle humour to a safety or lesson drill. For EACH rule, one character says ONE short lead-in sentence just before the narrator reads the rule word for word.
The lead-in sets a lively moment from the rule's own subject (for example "Hold on, before you forward that screenshot..." for a phone scam rule). It must NOT state, paraphrase, explain, add to or contradict any rule, give no new instruction, fact or number, and no quotation marks. Every lead-in is different.
"who" is one of the character ids. LANGUAGE: "lead" is written in ${LANG_NAMES[b.language]}, at most 100 characters.
${SAFE_STYLE}`,
      `Page: ${b.title}\nCharacters: ${b.cast.map((c) => `${c.id} (${c.name})`).join(", ")}\nRules:\n${b.rules.map((x) => `${x.id}: ${x.text}`).join("\n")}`,
      { maxTokens: 1400 },
    );
    const ids = new Set(b.cast.map((c) => c.id));
    const items = await Promise.all(
      b.rules.map(async (rule, i) => {
        const item = out.items.find((x) => x.ruleId === rule.id);
        const lead = item ? vetLead(item.lead, rule.text, b.language) : null;
        if (!item || !lead) return null;
        // Second opinion. If it cannot be given, the rule plays alone.
        try {
          await reserveCredits(key.own, 0.01);
          const a = await decide(key, "sarvam-prism", { rule: rule.text, lead_in: lead }, {
            bad: { type: "noul", instructions: "Does the lead-in add an instruction or fact, contradict the rule, or talk about something unrelated to the rule's subject?" },
          });
          if ((a.bad?.noul ?? 1) > 0.5) return null;
        } catch {
          return null;
        }
        return { ruleId: rule.id, who: ids.has(item.who) ? item.who : b.cast[i % b.cast.length].id, lead };
      }),
    );
    return Response.json({ items: items.filter(Boolean) });
  });
}
