/** Text layout for the canvas. Wraps by words and never cuts a grapheme. */

export interface TextBlock {
  lines: string[];
  width: number;
  lineHeight: number;
  height: number;
}

type Segmenter = { segment(input: string): Iterable<{ segment: string }> };
let graphemes: Segmenter | null | undefined;

export function splitGraphemes(text: string): string[] {
  if (graphemes === undefined) {
    graphemes = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
  }
  if (graphemes) return Array.from(graphemes.segment(text), (s) => s.segment);
  // Older browsers: keep combining marks and joiners with their base letter.
  return text.match(/[\s\S][\p{M}\u200c\u200d]*/gu) ?? [text];
}

/** Greedy wrap over a measuring function, so it can be tested without a canvas. */
export function wrapWords(text: string, maxWidth: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  let line = "";
  const push = () => {
    if (line) lines.push(line);
    line = "";
  };
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (measure(next) <= maxWidth) {
      line = next;
      continue;
    }
    push();
    if (measure(word) <= maxWidth) {
      line = word;
      continue;
    }
    // One word is wider than the box: break it between graphemes.
    for (const g of splitGraphemes(word)) {
      if (line && measure(line + g) > maxWidth) push();
      line += g;
    }
  }
  push();
  return lines;
}

const cache = new Map<string, TextBlock>();

export function layoutText(
  ctx: CanvasRenderingContext2D,
  text: string,
  font: string,
  size: number,
  maxWidth: number,
  leading = 1.5,
): TextBlock {
  const key = `${font}|${size}|${maxWidth}|${text}`;
  const hit = cache.get(key);
  if (hit) return hit;
  ctx.font = font;
  const lines = wrapWords(text, maxWidth, (s) => ctx.measureText(s).width);
  // Balance short last lines a little: a single hanging word looks like an error.
  if (lines.length > 1) {
    const last = lines[lines.length - 1];
    const prev = lines[lines.length - 2].split(" ");
    if (!last.includes(" ") && prev.length > 2) {
      const moved = `${prev[prev.length - 1]} ${last}`;
      if (ctx.measureText(moved).width <= maxWidth) {
        lines[lines.length - 2] = prev.slice(0, -1).join(" ");
        lines[lines.length - 1] = moved;
      }
    }
  }
  const width = Math.max(0, ...lines.map((l) => ctx.measureText(l).width));
  const block = { lines, width, lineHeight: size * leading, height: lines.length * size * leading };
  if (cache.size > 200) cache.clear();
  cache.set(key, block);
  return block;
}

/** Call after fonts load, so nothing measured with a fallback face survives. */
export function clearLayoutCache() {
  cache.clear();
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const k = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}
