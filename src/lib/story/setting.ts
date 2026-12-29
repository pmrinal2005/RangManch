/**
 * Where a scene happens, and when two descriptions are the same place. Shared
 * by the server and the browser so both count painted backdrops the same way.
 * No imports on purpose.
 */

/** Painted backdrops per story. Everything past this keeps a preset. */
export const MAX_PAINTINGS = 4;

const FILLER = new Set("a an the of in on at by with and or to from near under over inside outside some its it is are there where very full filled lined".split(" "));
/** A change of hour or weather is a different picture of the same spot. */
const MOMENT = ["night", "moonlit", "evening", "sunset", "dusk", "dawn", "sunrise", "morning", "rain", "rainy", "storm", "snow", "snowy", "underwater"];

export function placeWords(text: string): string[] {
  const words = text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !FILLER.has(w))
    .map((w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w));
  return [...new Set(words)].sort();
}

/** A stable id for a location: word order, articles and plurals do not matter. */
export function placeKey(text: string): string {
  let h = 2166136261;
  for (const c of placeWords(text).join(" ")) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return `loc-${h.toString(36)}`;
}

export function samePlace(a: string, b: string): boolean {
  const x = placeWords(a);
  const y = placeWords(b);
  if (!x.length || !y.length) return false;
  if (MOMENT.some((m) => x.includes(m) !== y.includes(m))) return false;
  const shared = x.filter((w) => y.includes(w)).length;
  return shared / (x.length + y.length - shared) >= 0.6;
}
