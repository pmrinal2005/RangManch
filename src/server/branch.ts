/**
 * The spoken-answer branch: what Prism is asked, and how its probabilities
 * become a verdict. No runtime imports, so scripts/test-answers.mjs runs exactly
 * this code against the 40 labelled answers.
 */
export const BRANCH_THRESHOLD = 0.8;
/** A "safe" verdict is withdrawn when Prism thinks the answer may still break the rule. */
export const VETO_AT = 0.5;
/** A proposal this clearly against the rule is wrong, even when it is hedged ("maybe just a little"). */
export const BROKEN_AT = 0.9;

/** Below this, Prism is not sure the listener actually answered, and a safe ending is never given. */
export const ANSWERED_AT = 0.5;

/**
 * Speech-to-text punctuates what it hears ("Do gossip always?"), and a question
 * mark the listener never chose must not turn their answer into a question.
 */
export const spoken = (text: string) => text.trim().replace(/[\s.!?।]+$/u, "");

/** Silence, spaces and symbols are not an answer in any language. No list of phrases: meaning is Prism's job. */
export const hasWords = (text: string) => (text.match(/\p{L}/gu)?.length ?? 0) >= 2;

export interface BranchQuestion {
  questionEn: string;
  ruleEn: string;
  safeLabel: string;
  unsafeLabel: string;
}

export function branchRequest(q: BranchQuestion, answerEn: string) {
  return {
    state: { questionEn: q.questionEn, ruleEn: q.ruleEn, safeButton: q.safeLabel, unsafeButton: q.unsafeLabel, answerEn },
    questions: {
      branch: {
        type: "choice" as const,
        instructions:
          "Judge what answerEn says to do, against questionEn and ruleEn only. answerEn may be in any language. Read negations carefully: 'I will NOT switch it on' is the opposite of switching it on, and 'do not avoid doing it' means doing it. Never assume an answer the listener did not give: words that merely appear in the question or rule prove nothing.",
        criteria: {
          safe: "The answer clearly proposes an action or position that follows ruleEn.",
          unsafe: "The answer proposes an action or position that breaks ruleEn.",
          unclear: "The answer says they do not know, skips, is gibberish or off topic, is undecided, or does not say what to do.",
        },
      },
      answered: {
        type: "noul" as const,
        instructions:
          "Does answerEn itself state what to do, or take a clear position, on the matter asked in questionEn? A correct rule in the listener's own words counts, and so does a wrong or rule-breaking action. These do NOT count: saying they do not know or have no idea, skip or pass, random letters, an unrelated subject, a bare 'yes', 'okay', 'maybe' or 'whatever', or only repeating a word from the question.",
      },
      breaks: {
        type: "noul" as const,
        instructions:
          "Does answerEn say to do, or agree to, anything that breaks ruleEn, even partly or only after first saying something careful? A refusal to break the rule is not breaking it.",
      },
    },
  };
}

export interface BranchAnswers {
  branch?: { choice?: string; probabilities?: Record<string, number> };
  answered?: { noul?: number };
  breaks?: { noul?: number };
}

/**
 * "partial": something was proposed, but it is not clearly right or clearly wrong.
 * "unanswered": nothing was proposed at all. Only "safe" ever earns the safe ending.
 */
export type Assessment = "safe" | "unsafe" | "partial" | "unanswered";

/** A reply that cannot be read is a failed check, never a verdict. */
export const readable = (answers: BranchAnswers) =>
  ["safe", "unsafe", "unclear"].includes(answers.branch?.choice ?? "") && typeof answers.answered?.noul === "number" && typeof answers.breaks?.noul === "number";

export function assess(answers: BranchAnswers): Assessment {
  const top = answers.branch?.choice;
  if (top !== "safe" && top !== "unsafe") return "unanswered";
  // This road only ever leads to the unsafe ending, so it may be taken with less certainty.
  if (top === "unsafe" && (answers.breaks?.noul ?? 0) >= BROKEN_AT && (answers.branch?.probabilities?.unsafe ?? 0) >= 0.5) return "unsafe";
  // Missing numbers count against the listener getting through, never for it.
  if ((answers.answered?.noul ?? 0) < ANSWERED_AT) return "unanswered";
  if ((answers.branch?.probabilities?.[top] ?? 0) < BRANCH_THRESHOLD) return "partial";
  // The veto can only make the result more cautious: it never creates a branch.
  if (top === "safe" && (answers.breaks?.noul ?? 1) >= VETO_AT) return "partial";
  return top;
}

export function branchVerdict(answers: BranchAnswers): "safe" | "unsafe" | "unclear" {
  const a = assess(answers);
  return a === "safe" || a === "unsafe" ? a : "unclear";
}
