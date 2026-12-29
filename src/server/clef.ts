/**
 * The blind test's options and pass rule. No runtime imports, so
 * scripts/calibrate-clef.mjs runs exactly this code.
 */
export const CLEF_STATE = "A flat storybook drawing on a white background.";
export const CLEF_QUESTION = "What does this drawing show?";
export const UNRECOGNISABLE = "unrecognisable";
// No "turkey": as a filler it beat a readable elephant in calibration.
const SPARES = ["hand fan", "tree", "fish", "house", "toolbox", "kettle", "chair"];

/** The same thing under another name, or its young: matched on the whole name. */
const SAME_THING = [
  ["dog", "puppy"], ["cat", "kitten"], ["cow", "calf"], ["goat", "kid goat"], ["horse", "pony", "foal"], ["hen", "chicken", "chick"],
  ["bicycle", "bike", "cycle"], ["spectacles", "glasses", "eyeglasses"], ["rabbit", "bunny"], ["boat", "ship"], ["house", "home"],
];
/**
 * Silhouette cousins from the calibration set: no flat drawing can separate them,
 * so offering one only splits the target's probability. Matched as whole words.
 */
const COUSINS: [string[], string[]][] = [
  [["peacock"], ["turkey"]],
  [["sitar"], ["banjo", "guitar", "lute"]],
  [["bucket"], ["cup", "mug", "pail"]],
  [["clay pot"], ["vase", "urn"]],
  [["buffalo"], ["goat"]],
  [["elephant"], ["rhinoceros", "rhino", "hippo", "hippopotamus"]],
  [["banyan tree", "banyan"], ["mushroom"]],
  [["hand pump", "handpump"], ["tap", "faucet"]],
];
const words = (s: string) => ` ${s.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;

/** True when `other` must not be offered against `target` (checked both ways round). */
export function isBlockedConfusable(target: string, other: string): boolean {
  const a = words(target);
  const b = words(other);
  if (SAME_THING.some((group) => group.some((w) => words(w) === a) && group.some((w) => words(w) === b))) return true;
  const has = (name: string, list: string[]) => list.some((w) => name.includes(words(w)));
  return COUSINS.some(([x, y]) => (has(a, x) && has(b, y)) || (has(a, y) && has(b, x)));
}

export const cleanConfusables = (target: string, list: string[]) => list.filter((w) => !isBlockedConfusable(target, w));

/** Exactly four look-alikes, none of them the target or a repeat: a repeat would split the target's probability. */
export function lookAlikes(target: string, confusables: string[]): string[] {
  const name = target.trim().toLowerCase();
  const seen = new Set([name, UNRECOGNISABLE]);
  const out: string[] = [];
  for (const word of [...confusables, ...SPARES]) {
    const k = word.trim().toLowerCase();
    // "toy kite" for "kite" is the same thing twice.
    if (!k || seen.has(k) || isBlockedConfusable(name, k) || ` ${k} `.includes(` ${name} `) || ` ${name} `.includes(` ${k} `)) continue;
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

/** At most three fellow cast members lead the look-alikes, so at least one generic one remains. */
export function castOptions(target: string, confusables: string[], cast: string[], random: () => number = Math.random) {
  const others = lookAlikes(target, cast).filter((w) => cast.includes(w)).slice(0, 3);
  const options = clefOptions(target, [...others, ...confusables], random);
  return { options, cast: options.filter((o) => others.includes(o)) };
}

/**
 * With cast-mates on offer the probability is split further, so the bar comes
 * down to 0.8 of the usual one, and in exchange no cast-mate may score higher.
 * PROVISIONAL like the threshold itself: re-check with live drawings.
 */
export const CAST_FACTOR = 0.8;

export function clefResult(answer: { choice?: string; probabilities?: Record<string, number> } | undefined, options: string[], target: string, threshold: number, cast: string[] = []) {
  const p = (name: string) => answer?.probabilities?.[`o${options.indexOf(name)}`] ?? 0;
  const pTarget = p(target.trim());
  const top = options[Number(answer?.choice?.slice(1))] ?? UNRECOGNISABLE;
  const rival = cast.find((name) => p(name) > pTarget);
  return { pTarget, top: rival ?? top, ok: !rival && pTarget >= (cast.length ? threshold * CAST_FACTOR : threshold), rival };
}
