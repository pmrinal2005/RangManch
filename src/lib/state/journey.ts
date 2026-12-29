/** What the listener did: kept for the story map, the debrief and the comic. */
import type { Lang, Story, Verdict } from "../contracts";
import { isTwistStep, verdictOfStep } from "../story/branch";

export type ChoiceKind = "choice" | "twist" | "drawing";
export type Rating = "safe" | "caution" | "risky";

export interface Decision {
  /** The road that led to this fork. */
  code: string;
  step: string;
  kind: ChoiceKind;
  question: string;
  /** The button label, the twist, or the name of the drawing. */
  label: string;
  /** The preset choice that was not taken, for the "what if" hint. */
  other: string;
  rating: Rating;
  lang: Lang;
  /** A spoken answer, as heard (in English). */
  said?: string;
  /** Drill: the rule that was asked. */
  ruleId?: string;
  /** Co-op: whose turn it was. */
  player?: string;
}

/** A drawing added on this device, without asking the writer for a new ending. */
export interface Sketched {
  /** The road that led to the fork where it was drawn. */
  code: string;
  /** Empty when the listener did not name it. */
  name: string;
  player?: string;
}

export interface Fork {
  question: string;
  safe: string;
  unsafe: string;
  lang: Lang;
}

export interface Journey {
  forks: Record<string, Fork>;
  /** Every branch ever taken, keyed by road including that step. */
  taken: Record<string, { label: string; kind: ChoiceKind }>;
  /** Full roads that reached an ending. */
  finished: string[];
}

export const NO_JOURNEY: Journey = { forks: {}, taken: {}, finished: [] };

export interface Player {
  name: string;
  lang: Lang;
}
export interface Coop {
  players: [Player, Player];
}

export const PLAYER_COLORS = ["#ff8a3d", "#2fb3a8"] as const;

/** Forks alternate. A story with a single fork hands it to the second player. */
export const turnOf = (chapter: number, total: number): 0 | 1 => (total < 2 ? 1 : ((chapter % 2) as 0 | 1));

export const forkOf = (story: Story): Fork => ({ question: story.question.text, safe: story.question.safeLabel, unsafe: story.question.unsafeLabel, lang: story.language });

/** Preset endings plus every twist ending found, out of at least 2^chapters. */
export function endingCount(j: Journey, chapters: number): { found: number; total: number } {
  const found = new Set(j.finished).size;
  const twisted = new Set(j.finished.filter((p) => [...p].some(isTwistStep))).size;
  return { found, total: Math.max(found, 2 ** chapters + twisted) };
}

export const RATING_POINTS: Record<Rating, number> = { safe: 100, caution: 50, risky: 0 };
export const readiness = (list: Decision[]) => (list.length ? Math.round(list.reduce((n, d) => n + RATING_POINTS[d.rating], 0) / list.length) : 0);

export const ratingOf = (v: Verdict): Rating => (v === "safe" ? "safe" : "risky");
export { verdictOfStep };
