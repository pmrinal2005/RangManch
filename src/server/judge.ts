/**
 * The one place a listener's words become a verdict: spoken answers and typed
 * "what would you do" actions both come through here. It fails closed: no words
 * means unanswered, and a reply Prism did not give properly is an error.
 */
import { assess, branchRequest, hasWords, readable, spoken, type Assessment, type BranchAnswers, type BranchQuestion } from "./branch";
import { decide, SarvamError, type Key } from "./sarvam";

export async function judgeAnswer(key: Key, question: BranchQuestion, answer: string): Promise<Assessment> {
  if (!hasWords(answer)) return "unanswered";
  const ask = branchRequest(question, spoken(answer));
  const answers = (await decide(key, "sarvam-prism", ask.state, ask.questions)) as BranchAnswers;
  if (!readable(answers)) throw new SarvamError(502, "unreadable verdict");
  return assess(answers);
}
