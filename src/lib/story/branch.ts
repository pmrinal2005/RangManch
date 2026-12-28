/**
 * A road through a story is a string of steps, one letter per fork:
 *   "s" / "u"        the two preset choices (safe / unsafe)
 *   "a".."i"         a spoken, typed or drawn twist that was judged safe
 *   "j".."r"         a twist that was judged risky
 * So a twist is simply one more branch, and ids never collide with the presets.
 */
import type { Verdict } from "../contracts";

export const SAFE_TWISTS = "abcdefghi";
export const UNSAFE_TWISTS = "jklmnopqr";

export const stepOf = (v: Verdict) => v[0];
export const isTwistStep = (step: string) => step !== "s" && step !== "u";
export const verdictOfStep = (step: string): Verdict => (step === "s" || SAFE_TWISTS.includes(step) ? "safe" : "unsafe");

/** The first free letter for a new twist with this verdict. The last one is reused when all are taken. */
export function twistLetter(verdict: Verdict, taken: (letter: string) => boolean): string {
  const pool = verdict === "safe" ? SAFE_TWISTS : UNSAFE_TWISTS;
  return [...pool].find((c) => !taken(c)) ?? pool[pool.length - 1];
}

export const CODE_PATTERN = /^[a-su]{0,4}$/;
export const PREFIXED_ID = /^p([a-su]{1,4})-(.+)$/;
