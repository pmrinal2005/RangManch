/**
 * The blind test's options and pass rule. No runtime imports, so
 * scripts/calibrate-clef.mjs runs exactly this code.
 */
export const CLEF_STATE = "A flat storybook drawing on a white background.";
export const CLEF_QUESTION = "What does this drawing show?";
export const UNRECOGNISABLE = "unrecognisable";
const SPARES = ["turkey", "hand fan", "tree", "fish", "house", "toolbox", "kettle", "chair"];

/** Exactly four look-alikes, none of them the target or a repeat: a repeat would split the target's probability. */
export function lookAlikes(target: string, confusables: string[]): string[] {
  const name = target.trim().toLowerCase();
  const seen = new Set([name, UNRECOGNISABLE]);
  const out: string[] = [];
  for (const word of [...confusables, ...SPARES]) {
    const k = word.trim().toLowerCase();
    // "toy kite" for "kite" is the same thing twice.
    if (!k || seen.has(k) || ` ${k} `.includes(` ${name} `) || ` ${name} `.includes(` ${k} `)) continue;
    seen.add(k);
    out.push(word.trim());
    if (out.length === 4) break;
  }
  return out;
}

/** Target, four look-alikes and "unrecognisable", in shuffled order. */
export function clefOptions(target: string, confusables: string[], random: () => number = Math.random): string[] {
  const list = [target.trim(), ...lookAlikes(target, confusables), UNRECOGNISABLE];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export const clefQuestions = (options: string[]) => ({
  what: { type: "choice" as const, instructions: CLEF_QUESTION, criteria: Object.fromEntries(options.map((o, i) => [`o${i}`, o])) },
});

export function clefResult(answer: { choice?: string; probabilities?: Record<string, number> } | undefined, options: string[], target: string, threshold: number) {
  const pTarget = answer?.probabilities?.[`o${options.indexOf(target.trim())}`] ?? 0;
  const top = options[Number(answer?.choice?.slice(1))] ?? UNRECOGNISABLE;
  return { pTarget, top, ok: pTarget >= threshold };
}
