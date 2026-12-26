/**
 * The spoken-answer branch: what Prism is asked, and how its probabilities
 * become a verdict. No runtime imports, so scripts/test-answers.mjs runs exactly
 * this code against the 40 labelled answers.
 */
export const BRANCH_THRESHOLD = 0.8;
/** A "safe" verdict is withdrawn when Prism thinks the answer may still break the rule. */
export const VETO_AT = 0.5;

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
          "Judge what answerEn says to do, against questionEn and ruleEn. Read negations carefully: 'I will NOT switch it on' is the opposite of switching it on.",
        criteria: {
          safe: "The answer proposes an action that follows ruleEn.",
          unsafe: "The answer proposes an action that breaks ruleEn.",
          unclear: "The answer is off topic, undecided, or does not say what to do.",
        },
      },
      breaks: {
        type: "noul" as const,
        instructions:
          "Does answerEn say to do, or agree to, anything that breaks ruleEn, even partly or only after first saying something careful? A refusal to break the rule is not breaking it.",
      },
    },
  };
}

export function branchVerdict(answers: { branch?: { choice?: string; probabilities?: Record<string, number> }; breaks?: { noul?: number } }): "safe" | "unsafe" | "unclear" {
  const top = answers.branch?.choice;
  if (top !== "safe" && top !== "unsafe") return "unclear";
  if ((answers.branch?.probabilities?.[top] ?? 0) < BRANCH_THRESHOLD) return "unclear";
  // The veto can only make the result more cautious: it never creates a branch.
  if (top === "safe" && (answers.breaks?.noul ?? 0) >= VETO_AT) return "unclear";
  return top;
}
