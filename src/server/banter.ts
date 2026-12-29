/**
 * Safety Drill character intros. The rules themselves are never sent back by the
 * model: it only writes a lead-in, and anything doubtful is dropped so the rule
 * plays alone.
 */
import type { Lang } from "@/lib/contracts";

/** Words that could turn a lead-in into an instruction that fights the rule. */
const RISKY = /\b(ignore|skip|no need|don'?t need|optional|doesn'?t matter|forget the rule|it'?s fine|safe to)\b|ज़रूरत नहीं|जरूरत नहीं|প্রয়োজন নেই|தேவையில்லை/i;

const SCRIPT: Record<Lang, RegExp> = {
  hi: /[\u0900-\u097f]/, mr: /[\u0900-\u097f]/, bn: /[\u0980-\u09ff]/, pa: /[\u0a00-\u0a7f]/, gu: /[\u0a80-\u0aff]/, or: /[\u0b00-\u0b7f]/,
  ta: /[\u0b80-\u0bff]/, te: /[\u0c00-\u0c7f]/, kn: /[\u0c80-\u0cff]/, ml: /[\u0d00-\u0d7f]/, en: /[a-z]/i,
};

const words = (t: string) => t.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter((w) => w.length > 3);

/** Returns the cleaned lead-in, or null when it must not be used. */
export function vetLead(raw: string, rule: string, lang: Lang): string | null {
  const lead = raw.replace(/^["“”'\s]+|["“”\s]+$/g, "").replace(/\s+/g, " ").trim();
  if (lead.length < 8 || lead.length > 130) return null;
  if (!SCRIPT[lang].test(lead)) return null;
  // One sentence only.
  if (/[.!?।](?=\s+\S)/.test(lead.replace(/\.{2,}|…/g, ","))) return null;
  // No numbers or quotations: those belong to the rule, never to the banter.
  if (/\p{N}|["“”]/u.test(lead) || RISKY.test(lead)) return null;
  // A lead-in that restates the rule would be a paraphrase.
  const own = words(lead);
  const source = new Set(words(rule));
  if (own.length > 3 && own.filter((w) => source.has(w)).length / own.length > 0.55) return null;
  return lead;
}
