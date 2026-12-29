import type { Asset, Emotion, Lang, Scene, Story } from "../contracts";
import type { Frame } from "../format";
import { splitGraphemes } from "../render/layout";
import type { CameraMove, Mood } from "../story/mood";

/** Everything draw() needs to know about time. Rebuilt, never mutated. */
export interface TimedLine {
  id: string;
  who: string;
  text: string;
  emotion: Emotion;
  startMs: number;
  endMs: number;
  /** Loudness 0..1, one value every ENVELOPE_STEP ms. Drives the mouth. */
  envelope: number[];
  voiced: boolean;
  /** Safety drill only: a character's intro, or the page's exact rule. */
  kind?: "lead" | "rule";
  tag?: string;
}

export interface Timeline {
  scene: Scene;
  lines: TimedLine[];
  durationMs: number;
  lang: Lang;
  font: string;
  /** When each drawing appears, in scene time. PRESENT means it already has. */
  arrivals: Record<string, number>;
  /** Drawings that came late: a simple shape holds their place until they arrive. */
  standIns?: Record<string, true>;
  captions: boolean;
  /** The picture's shape. Left out, it is the original 9:16 stage. */
  frame?: Frame;
  /** Caption height in stage units. Set from the reader's choice and the stage width. */
  captionSize?: number;
  reduced: boolean;
  /** Question scene: dims everyone but the asker. */
  question?: { asker: string; tiltFrom?: number; thinkingFrom?: number };
  tone?: "safe" | "unsafe";
  /** The painted backdrop missed this place's first showing, so it fades in now. */
  fadeBackdrop?: boolean;
  /** Lighting and ambient beat, and the one being faded out. */
  mood?: Mood;
  moodFrom?: Mood;
  /** Direction for the camera. Left out, it eases toward the scene's focus. */
  camera?: CameraMove;
  /** Softer camera moves, for the exported reel. The live stage leaves this out. */
  gentle?: boolean;
  /** Set when the last ending line is over. */
  confettiFrom?: number;
  prelude?: { title?: string; titleAt: number; brief?: string; briefAt: number };
}

export const ENVELOPE_STEP = 40;
export const PRESENT = -1e7;
const LEAD_IN = 450;
const GAP = 280;
const TURN = 120;
const TAIL = 650;

/** Reading time for a line that has no audio. */
export function estimateMs(text: string): number {
  return Math.max(1400, 500 + splitGraphemes(text).length * 72);
}

/** A steady talking rhythm for lines without audio. Deterministic. */
export function syntheticEnvelope(ms: number): number[] {
  const n = Math.ceil(ms / ENVELOPE_STEP);
  return Array.from({ length: n }, (_, i) => {
    const edge = Math.min(1, i / 3, (n - i) / 5);
    return Math.max(0, edge * (0.42 + 0.36 * Math.sin(i * 0.95) + 0.2 * Math.sin(i * 0.37 + 1)));
  });
}

export interface VoicedClip {
  durationMs: number;
  envelope: number[];
}

/** Audio duration sets scene duration. Without audio, text length does. */
export function buildTimeline(
  scene: Scene,
  story: Pick<Story, "language">,
  clips: Record<string, VoicedClip | undefined>,
  opts: { font: string; arrivals: Record<string, number>; reduced: boolean; captions?: boolean },
): Timeline {
  let at = LEAD_IN;
  const lines = scene.lines.map((l, i) => {
    // A change of speaker gets a slightly longer breath than a continuation.
    if (i && scene.lines[i - 1].who !== l.who) at += TURN;
    const clip = clips[l.id];
    const ms = clip ? clip.durationMs : estimateMs(l.text);
    const line: TimedLine = {
      id: l.id,
      who: l.who,
      text: l.text,
      emotion: l.emotion,
      startMs: at,
      endMs: at + ms,
      envelope: clip ? clip.envelope : syntheticEnvelope(ms),
      voiced: Boolean(clip),
    };
    at += ms + GAP;
    return line;
  });
  return {
    scene,
    lines,
    durationMs: at - GAP + TAIL,
    lang: story.language,
    font: opts.font,
    arrivals: opts.arrivals,
    captions: opts.captions ?? true,
    reduced: opts.reduced,
  };
}

/** The next moment when nobody is speaking. Late drawings are swapped in here. */
export function nextGap(tl: Timeline, tMs: number): number {
  const during = tl.lines.find((l) => tMs >= l.startMs - 40 && tMs < l.endMs);
  return during ? during.endMs + 30 : tMs;
}

export function lineAt(tl: Timeline, tMs: number): TimedLine | undefined {
  return tl.lines.find((l) => tMs >= l.startMs && tMs < l.endMs + GAP * 0.7);
}

export function envelopeAt(line: TimedLine | undefined, tMs: number): number {
  if (!line || tMs < line.startMs || tMs > line.endMs) return 0;
  const pos = (tMs - line.startMs) / ENVELOPE_STEP;
  const i = Math.floor(pos);
  const a = line.envelope[i] ?? 0;
  const b = line.envelope[i + 1] ?? 0;
  return a + (b - a) * (pos - i);
}

/** A silent, fully drawn still. Used by tiles and posters. */
export function stillTimeline(scene: Scene, story: Story, reduced = true): Timeline {
  return {
    scene,
    lines: [],
    durationMs: 1,
    lang: story.language,
    font: "sans-serif",
    arrivals: Object.fromEntries(story.entities.map((c) => [c.assetId, PRESENT])),
    captions: false,
    reduced,
  };
}

/** A single drawing on its own, for chips and the drawing queue. */
export function assetBox(asset: Asset, size: number, pad = 0.1) {
  const inner = size * (1 - pad * 2);
  const scale = Math.min(inner / asset.w, inner / asset.h);
  return { scale, x: (size - asset.w * scale) / 2, y: (size - asset.h * scale) / 2 };
}
