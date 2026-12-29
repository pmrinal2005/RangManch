import { SAMPLE_PAGE } from "@/fixtures/stories";
import { LangSchema } from "@/lib/contracts";
import { ACCEPTED_TYPES, MAX_PAGE_BYTES } from "@/lib/upload";
import { POST as sample } from "@/server/sample/extract";
import { readPage } from "@/server/extract";
import { formBody, Invalid, route } from "@/server/route";
import { decide } from "@/server/sarvam";
import { createSession, newStoryId, QuotaExhausted, reserveCredits, storiesLeft } from "@/server/store";
import type { Session } from "@/server/story";

export const maxDuration = 60;

export function POST(req: Request) {
  return route(req, sample, async (r, key) => {
    const form = await formBody(r);
    const file = form.get("file");
    const useSample = form.get("sample") === "true";
    if (!useSample) {
      if (!(file instanceof Blob)) throw new Invalid("file");
      if (!ACCEPTED_TYPES.includes(file.type)) throw new Invalid("file.type");
      if (file.size > MAX_PAGE_BYTES) throw new Invalid("file.size");
    }
    if (!key.own && (await storiesLeft(r)) <= 0) throw new QuotaExhausted();
    // Optional: what the page is written in. Improves reading, and names the voice.
    const hint = LangSchema.safeParse(form.get("language")).data;
    const id = newStoryId();
    let extraction = { ...SAMPLE_PAGE, id };
    let consequences: Record<string, string> = {};
    let details: Record<string, string> = {};
    if (!useSample) {
      await reserveCredits(key.own, 1);
      ({ extraction, consequences, details } = await readPage(key, file as Blob, id, hint));
      if (extraction.rules.length) {
        // Suitability before anything is drawn. An unsuitable page yields no rules.
        await reserveCredits(key.own, 0.01);
        const check = await decide(key, "sarvam-prism", extraction.rules.map((x) => x.text).join("\n"), {
          suitable: { type: "noul", instructions: "Are these rules, instructions, tips or lessons (work, behaviour, health, safety, school, language or everyday life) suitable to illustrate for all ages?" },
        });
        if ((check.suitable?.noul ?? 0) < 0.3) extraction = { ...extraction, rules: [] };
      }
    }
    const first = extraction.rules[0]?.text ?? "";
    const session: Session = {
      mode: "drill",
      idea: "",
      language: hint ?? languageOf(extraction.rules.map((x) => x.text).join(" ")),
      title: extraction.page.blocks.find((b) => b.style === "title")?.text ?? "Safety drill",
      brief: first.slice(0, 240) || "Safety drill",
      extraction,
      consequences,
      details,
    };
    await createSession(id, session);
    return Response.json({ extraction });
  }, { creates: true });
}

/** By script. Devanagari is read as Hindi; the viewer can switch language. */
function languageOf(text: string): Session["language"] {
  const scripts: [RegExp, Session["language"]][] = [
    [/[\u0900-\u097f]/, "hi"], [/[\u0980-\u09ff]/, "bn"], [/[\u0a00-\u0a7f]/, "pa"], [/[\u0a80-\u0aff]/, "gu"], [/[\u0b00-\u0b7f]/, "or"],
    [/[\u0b80-\u0bff]/, "ta"], [/[\u0c00-\u0c7f]/, "te"], [/[\u0c80-\u0cff]/, "kn"], [/[\u0d00-\u0d7f]/, "ml"],
  ];
  return scripts.find(([re]) => re.test(text))?.[1] ?? "en";
}
