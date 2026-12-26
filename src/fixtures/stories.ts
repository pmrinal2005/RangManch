import type { z } from "zod";
import {
  ExtractionSchema,
  SceneSchema,
  StorySchema,
  type Emotion,
  type Extraction,
  type Lang,
  type Mode,
  type Palette,
  type Scene,
  type Story,
} from "@/lib/contracts";
import peacockText from "./text/peacock.json";
import elephantText from "./text/elephant.json";
import kiteText from "./text/kite.json";
import spillText from "./text/spill.json";
import manifest from "./audio-manifest.json";
import voiced from "./voiced.json";

type TextPack = { order: string[] } & Record<Lang, string[]>;
type PlaceInput = z.input<typeof SceneSchema>["place"][number];
type LineSpec = [key: string, who: string, emotion?: Emotion];

interface SceneSpec {
  id: string;
  slot: Scene["slot"];
  backdrop: Scene["backdrop"];
  focus?: string;
  place: PlaceInput[];
  lines: LineSpec[];
  sourcePath?: string;
  noConsequence?: boolean;
}

interface FixtureSpec {
  id: FixtureId;
  mode: Mode;
  native: Lang;
  text: TextPack;
  palette: Palette;
  cast: [id: string, assetId: string, hero: boolean, name?: string][];
  asker: string;
  /** Which of optA and optB in the text file is the safe one. */
  safe: "a" | "b";
  scenes: SceneSpec[];
  /** Words that match a spoken or typed idea to this sample. */
  match: RegExp;
  poster: { scene: string; tMs: number };
  /** Running time with one ending, measured from the recordings. */
  seconds: number;
}

export const FIXTURE_IDS = ["peacock", "elephant", "kite", "spill"] as const;
export type FixtureId = (typeof FIXTURE_IDS)[number];
export const isFixtureId = (v: unknown): v is FixtureId => FIXTURE_IDS.includes(v as FixtureId);

const SPECS: Record<FixtureId, FixtureSpec> = {
  peacock: {
    id: "peacock",
    mode: "open",
    native: "hi",
    text: peacockText as unknown as TextPack,
    palette: { primary: "#1F8A8C", secondary: "#F2A03D", accent: "#D9456F", sky: "#FBE3B5", ground: "#E0A868", ink: "#2A1B3D", light: "#FFF8EA" },
    cast: [["mor", "peacock", true], ["meena", "meena", true], ["cycle", "cycle", false], ["toolbox", "toolbox", false]],
    asker: "mor",
    safe: "a",
    match: /peacock|cycle|bike|bicycle|mechanic|मोर|साइकिल|மயில்|சைக்கிள்|ময়ূর|నెమలి|મોર|ನವಿಲು|മയിൽ|ਮੋਰ|ମୟୂର|मोराच/i,
    poster: { scene: "s1", tMs: 4200 },
    seconds: 33,
    scenes: [
      { id: "s1", slot: "scene-1", backdrop: "bazaar", focus: "mor", place: [{ ref: "mor", x: 128, y: 500, scale: 0.98, emotion: "happy", z: 1 }, { ref: "cycle", x: 268, y: 524, scale: 0.72, z: 2 }, { ref: "toolbox", x: 56, y: 528, scale: 0.62, z: 3 }], lines: [["s1a", "narrator"], ["s1b", "mor", "happy"]] },
      { id: "s2", slot: "scene-2", backdrop: "bazaar", focus: "meena", place: [{ ref: "mor", x: 104, y: 498, scale: 0.86, z: 1 }, { ref: "meena", x: 258, y: 512, scale: 1.02, flip: true, enter: "right", emotion: "surprised", z: 2 }], lines: [["s2a", "narrator"], ["s2b", "meena", "surprised"]] },
      { id: "s3", slot: "scene-3", backdrop: "bazaar", focus: "cycle", place: [{ ref: "mor", x: 92, y: 494, scale: 0.84, z: 1, emotion: "worried" }, { ref: "meena", x: 290, y: 498, scale: 0.98, flip: true, z: 1, emotion: "worried" }, { ref: "cycle", x: 190, y: 540, scale: 0.86, z: 2 }], lines: [["s3a", "mor", "worried"], ["s3b", "meena", "worried"]] },
      { id: "q", slot: "question", backdrop: "bazaar", focus: "mor", place: [{ ref: "meena", x: 296, y: 494, scale: 0.92, flip: true, z: 0, emotion: "worried" }, { ref: "cycle", x: 250, y: 534, scale: 0.7, z: 1 }, { ref: "mor", x: 128, y: 502, scale: 1, z: 2, emotion: "neutral" }], lines: [["q", "mor"]] },
      { id: "safe1", slot: "ending-1", backdrop: "bazaar", focus: "mor", place: [{ ref: "mor", x: 112, y: 498, scale: 0.92, emotion: "happy", z: 1 }, { ref: "toolbox", x: 44, y: 534, scale: 0.6, z: 3 }, { ref: "cycle", x: 226, y: 530, scale: 0.82, z: 2 }, { ref: "meena", x: 300, y: 494, scale: 0.88, flip: true, emotion: "happy", z: 0 }], lines: [["safe1a", "mor", "happy"]] },
      { id: "safe2", slot: "ending-2", backdrop: "fair", focus: "meena", place: [{ ref: "cycle", x: 92, y: 534, scale: 0.72, z: 1 }, { ref: "meena", x: 196, y: 516, scale: 1.12, emotion: "happy", z: 2 }], lines: [["safe2a", "meena", "happy"]] },
      { id: "unsafe1", slot: "ending-1", backdrop: "slope", focus: "meena", place: [{ ref: "meena", x: 120, y: 448, scale: 0.84, travel: 88, rot: 12, emotion: "surprised", z: 1 }, { ref: "cycle", x: 126, y: 490, scale: 0.86, travel: 88, rot: 18, z: 2 }], lines: [["unsafe1a", "narrator"], ["unsafe1b", "meena", "surprised"]] },
      { id: "unsafe2", slot: "ending-2", backdrop: "slope", focus: "mor", place: [{ ref: "cycle", x: 258, y: 560, scale: 0.68, rot: -28, z: 3 }, { ref: "meena", x: 272, y: 508, scale: 0.9, flip: true, emotion: "worried", z: 1 }, { ref: "mor", x: 108, y: 496, scale: 0.88, emotion: "neutral", z: 2 }], lines: [["unsafe2a", "mor"]] },
    ],
  },
  elephant: {
    id: "elephant",
    mode: "open",
    native: "ta",
    text: elephantText as unknown as TextPack,
    palette: { primary: "#8A9BC4", secondary: "#F2C14E", accent: "#E4572E", sky: "#5B82B8", ground: "#5E8C61", ink: "#1D2340", light: "#FDF6E3" },
    cast: [["thumbi", "elephant", true], ["kavin", "kavin", true], ["umbrella", "umbrella", false], ["tree", "tree", false]],
    asker: "thumbi",
    safe: "b",
    match: /elephant|umbrella|rain|storm|हाथी|छाता|யானை|குடை|மழை|হাতি|ఏనుగు|હાથી|ಆನೆ|ആന|ਹਾਥੀ|ହାତୀ|हत्ती/i,
    poster: { scene: "s1", tMs: 4200 },
    seconds: 34,
    scenes: [
      { id: "s1", slot: "scene-1", backdrop: "rain", focus: "thumbi", place: [{ ref: "umbrella", x: 218, y: 420, scale: 1.12, z: 0 }, { ref: "thumbi", x: 180, y: 520, scale: 1.02, emotion: "happy", z: 1 }], lines: [["s1a", "narrator"], ["s1b", "thumbi", "happy"]] },
      { id: "s2", slot: "scene-2", backdrop: "rain", focus: "kavin", place: [{ ref: "umbrella", x: 178, y: 424, scale: 1.05, z: 0 }, { ref: "thumbi", x: 132, y: 514, scale: 0.92, z: 1 }, { ref: "kavin", x: 282, y: 522, scale: 0.98, flip: true, enter: "right", emotion: "surprised", z: 2 }], lines: [["s2a", "narrator"], ["s2b", "kavin", "surprised"]] },
      { id: "s3", slot: "scene-3", backdrop: "rain", focus: "thumbi", place: [{ ref: "tree", x: 288, y: 470, scale: 0.92, z: 0 }, { ref: "thumbi", x: 172, y: 524, scale: 0.86, z: 1 }, { ref: "kavin", x: 58, y: 526, scale: 0.92, emotion: "worried", z: 2 }], lines: [["s3a", "thumbi"], ["s3b", "kavin", "worried"]] },
      { id: "q", slot: "question", backdrop: "rain", focus: "thumbi", place: [{ ref: "tree", x: 300, y: 466, scale: 0.86, z: 0 }, { ref: "kavin", x: 58, y: 520, scale: 0.9, emotion: "worried", z: 1 }, { ref: "thumbi", x: 176, y: 524, scale: 0.98, emotion: "worried", z: 2 }], lines: [["q", "thumbi", "worried"]] },
      { id: "safe1", slot: "ending-1", backdrop: "home", focus: "kavin", place: [{ ref: "thumbi", x: 118, y: 514, scale: 0.88, emotion: "happy", enter: "left", z: 1 }, { ref: "kavin", x: 276, y: 524, scale: 1.04, flip: true, emotion: "happy", z: 2 }], lines: [["safe1a", "kavin", "happy"]] },
      { id: "safe2", slot: "ending-2", backdrop: "home", focus: "thumbi", place: [{ ref: "umbrella", x: 316, y: 492, scale: 0.5, rot: 172, z: 0 }, { ref: "thumbi", x: 154, y: 518, scale: 0.98, emotion: "happy", z: 1 }, { ref: "kavin", x: 294, y: 528, scale: 0.9, flip: true, emotion: "happy", z: 2 }], lines: [["safe2a", "thumbi", "happy"]] },
      { id: "unsafe1", slot: "ending-1", backdrop: "rain", focus: "kavin", place: [{ ref: "tree", x: 278, y: 468, scale: 0.98, rot: 4, z: 0 }, { ref: "thumbi", x: 206, y: 522, scale: 0.82, emotion: "surprised", flip: true, z: 1 }, { ref: "kavin", x: 78, y: 526, scale: 0.98, flip: true, emotion: "surprised", z: 2 }], lines: [["unsafe1a", "narrator"], ["unsafe1b", "kavin", "surprised"]] },
      { id: "unsafe2", slot: "ending-2", backdrop: "home", focus: "thumbi", place: [{ ref: "thumbi", x: 148, y: 518, scale: 0.98, emotion: "worried", z: 1 }, { ref: "kavin", x: 292, y: 526, scale: 0.92, flip: true, emotion: "neutral", z: 2 }], lines: [["unsafe2a", "thumbi"]] },
    ],
  },
  kite: {
    id: "kite",
    mode: "open",
    native: "en",
    text: kiteText as unknown as TextPack,
    palette: { primary: "#E4483B", secondary: "#F7B538", accent: "#3C7F86", sky: "#BFE3F2", ground: "#D98E5F", ink: "#2B2A3A", light: "#FFFDF5" },
    cast: [["anu", "anu", true], ["kaka", "crow", true], ["kite", "kite", false], ["pole", "pole", false]],
    asker: "kaka",
    safe: "a",
    match: /kite|crow|roof|wire|पतंग|कौआ|பட்டம்|காகம்|ঘুড়ি|గాలిపటం|પતંગ|ಗಾಳಿಪಟ|പട്ടം|ਪਤੰਗ|ଗୁଡ଼ି|कावळा/i,
    poster: { scene: "s1", tMs: 3600 },
    seconds: 31,
    scenes: [
      { id: "s1", slot: "scene-1", backdrop: "rooftop", focus: "anu", place: [{ ref: "kite", x: 246, y: 262, scale: 0.8, rot: 18, z: 0 }, { ref: "kaka", x: 72, y: 402, scale: 0.72, z: 1, emotion: "happy" }, { ref: "anu", x: 178, y: 524, scale: 1.12, emotion: "happy", z: 2 }], lines: [["s1a", "narrator"], ["s1b", "kaka", "happy"]] },
      { id: "s2", slot: "scene-2", backdrop: "rooftop", focus: "anu", place: [{ ref: "kite", x: 250, y: 296, scale: 0.72, rot: 34, z: 0 }, { ref: "anu", x: 146, y: 524, scale: 1.12, emotion: "worried", z: 2 }], lines: [["s2a", "narrator"], ["s2b", "anu", "worried"]] },
      { id: "s3", slot: "scene-3", backdrop: "rooftop", focus: "kaka", place: [{ ref: "kite", x: 250, y: 296, scale: 0.72, rot: 34, z: 0 }, { ref: "kaka", x: 278, y: 404, scale: 0.86, flip: true, emotion: "worried", z: 1 }, { ref: "pole", x: 176, y: 500, scale: 0.94, rot: 10, z: 1 }, { ref: "anu", x: 118, y: 524, scale: 1.08, emotion: "neutral", z: 2 }], lines: [["s3a", "anu"], ["s3b", "kaka", "worried"]] },
      { id: "q", slot: "question", backdrop: "rooftop", focus: "kaka", place: [{ ref: "anu", x: 82, y: 524, scale: 1, emotion: "worried", z: 1 }, { ref: "kaka", x: 226, y: 440, scale: 1.12, flip: true, z: 2 }], lines: [["q", "kaka"]] },
      { id: "safe1", slot: "ending-1", backdrop: "rooftop", focus: "anu", place: [{ ref: "kite", x: 250, y: 296, scale: 0.72, rot: 34, z: 0 }, { ref: "kaka", x: 288, y: 404, scale: 0.78, flip: true, emotion: "happy", z: 1 }, { ref: "anu", x: 146, y: 524, scale: 1.12, emotion: "happy", z: 2 }], lines: [["safe1a", "anu", "happy"]] },
      { id: "safe2", slot: "ending-2", backdrop: "rooftop", focus: "kaka", place: [{ ref: "kite", x: 98, y: 266, scale: 0.86, rot: -14, z: 0 }, { ref: "anu", x: 116, y: 524, scale: 1.06, emotion: "happy", z: 1 }, { ref: "kaka", x: 262, y: 424, scale: 0.98, flip: true, emotion: "happy", z: 2 }], lines: [["safe2a", "kaka", "happy"]] },
      { id: "unsafe1", slot: "ending-1", backdrop: "rooftop", focus: "anu", place: [{ ref: "kite", x: 250, y: 296, scale: 0.72, rot: 40, z: 0 }, { ref: "pole", x: 262, y: 556, scale: 0.9, rot: 82, z: 1 }, { ref: "anu", x: 124, y: 524, scale: 1.1, emotion: "surprised", z: 2 }], lines: [["unsafe1a", "narrator"], ["unsafe1b", "anu", "surprised"]] },
      { id: "unsafe2", slot: "ending-2", backdrop: "rooftop", focus: "kaka", place: [{ ref: "anu", x: 108, y: 524, scale: 1.04, emotion: "worried", z: 1 }, { ref: "kaka", x: 256, y: 428, scale: 1, flip: true, z: 2 }], lines: [["unsafe2a", "kaka"]] },
    ],
  },
  spill: {
    id: "spill",
    mode: "drill",
    native: "en",
    text: spillText as unknown as TextPack,
    palette: { primary: "#3D6FB6", secondary: "#F2B632", accent: "#E2563B", sky: "#DDE5EC", ground: "#B9C2CC", ink: "#1F2533", light: "#FFFFFF" },
    cast: [["ravi", "ravi", true], ["farida", "farida", true], ["ravi-geared", "ravi-geared", false, "name:ravi"], ["drum", "drum", false], ["spill", "spill", false], ["gloves", "gloves", false], ["goggles", "goggles", false], ["kit", "kit", false]],
    asker: "farida",
    safe: "a",
    match: /spill|acid|safety|drill|glove|goggle/i,
    poster: { scene: "s1", tMs: 4200 },
    seconds: 34,
    scenes: [
      { id: "s1", slot: "scene-1", backdrop: "workshop", focus: "ravi", sourcePath: "rule-1", place: [{ ref: "spill", x: 248, y: 552, scale: 0.92, z: 0 }, { ref: "drum", x: 296, y: 528, scale: 0.86, rot: -74, z: 1 }, { ref: "ravi", x: 110, y: 520, scale: 0.98, emotion: "surprised", z: 2 }], lines: [["s1a", "narrator"], ["s1b", "ravi", "surprised"]] },
      { id: "s2", slot: "scene-2", backdrop: "workshop", focus: "farida", sourcePath: "rule-2", place: [{ ref: "farida", x: 92, y: 516, scale: 0.94, z: 1 }, { ref: "ravi", x: 286, y: 516, scale: 0.94, flip: true, emotion: "worried", z: 1 }, { ref: "gloves", x: 164, y: 540, scale: 0.5, z: 3 }, { ref: "goggles", x: 222, y: 548, scale: 0.5, z: 3 }], lines: [["s2a", "farida"], ["s2b", "ravi", "worried"]] },
      { id: "s3", slot: "scene-3", backdrop: "workshop", focus: "kit", sourcePath: "rule-3", place: [{ ref: "farida", x: 78, y: 514, scale: 0.92, z: 1 }, { ref: "ravi", x: 290, y: 514, scale: 0.92, flip: true, z: 1 }, { ref: "kit", x: 184, y: 536, scale: 0.82, z: 2 }], lines: [["s3a", "farida"], ["s3b", "ravi"]] },
      { id: "q", slot: "question", backdrop: "workshop", focus: "farida", sourcePath: "rule-2", place: [{ ref: "spill", x: 262, y: 554, scale: 0.8, z: 0 }, { ref: "ravi", x: 284, y: 510, scale: 0.88, flip: true, z: 1 }, { ref: "farida", x: 126, y: 520, scale: 1, z: 2 }], lines: [["q", "farida"]] },
      { id: "safe1", slot: "ending-1", backdrop: "workshop", focus: "ravi-geared", sourcePath: "rule-2", place: [{ ref: "farida", x: 74, y: 512, scale: 0.9, emotion: "happy", z: 1 }, { ref: "ravi-geared", x: 216, y: 522, scale: 1.02, emotion: "happy", z: 2 }], lines: [["safe1a", "ravi-geared", "happy"]] },
      { id: "safe2", slot: "ending-2", backdrop: "workshop", focus: "farida", sourcePath: "rule-3", place: [{ ref: "spill", x: 222, y: 556, scale: 0.72, z: 0 }, { ref: "farida", x: 90, y: 514, scale: 0.96, emotion: "happy", z: 1 }, { ref: "ravi-geared", x: 290, y: 512, scale: 0.92, flip: true, emotion: "happy", z: 1 }, { ref: "kit", x: 196, y: 548, scale: 0.6, z: 3 }], lines: [["safe2a", "farida", "happy"]] },
      { id: "unsafe1", slot: "ending-1", backdrop: "workshop", focus: "farida", sourcePath: "rule-2", noConsequence: true, place: [{ ref: "ravi", x: 284, y: 514, scale: 0.92, flip: true, emotion: "worried", z: 1 }, { ref: "farida", x: 108, y: 518, scale: 1, emotion: "neutral", z: 2 }], lines: [["unsafe1a", "farida"], ["unsafe1b", "narrator"]] },
      { id: "unsafe2", slot: "ending-2", backdrop: "workshop", focus: "ravi", sourcePath: "rule-2", noConsequence: true, place: [{ ref: "farida", x: 78, y: 512, scale: 0.92, z: 1 }, { ref: "ravi", x: 216, y: 520, scale: 1, z: 2 }, { ref: "gloves", x: 104, y: 548, scale: 0.46, z: 3 }, { ref: "goggles", x: 304, y: 552, scale: 0.5, z: 3 }], lines: [["unsafe2a", "ravi"]] },
    ],
  },
};

export interface StoryBundle {
  story: Story;
  scenes: Record<string, Scene>;
}

const built = new Map<string, StoryBundle>();

export function buildStory(id: FixtureId, language?: Lang): StoryBundle {
  const spec = SPECS[id];
  const lang = language ?? spec.native;
  const key = `${id}:${lang}`;
  const hit = built.get(key);
  if (hit) return hit;
  const row = spec.text[lang];
  const t = (k: string) => {
    const i = spec.text.order.indexOf(k);
    if (i < 0) throw new Error(`missing text ${id}.${k}`);
    return row[i];
  };
  const story = StorySchema.parse({
    id,
    mode: spec.mode,
    language: lang,
    title: t("title"),
    brief: t("brief"),
    palette: spec.palette,
    entities: spec.cast.map(([cid, assetId, hero, name]) => {
      const key = name ?? `name:${cid}`;
      return { id: cid, assetId, hero, name: spec.text.en[spec.text.order.indexOf(key)], nameLocal: t(key) };
    }),
    question: {
      asker: spec.asker,
      lineId: "q",
      text: t("q"),
      reaskId: "re",
      reask: t("re"),
      safeLabel: t(spec.safe === "a" ? "optA" : "optB"),
      unsafeLabel: t(spec.safe === "a" ? "optB" : "optA"),
    },
  });
  const scenes = Object.fromEntries(
    spec.scenes.map((s) => [
      s.id,
      SceneSchema.parse({ ...s, lines: s.lines.map(([lid, who, emotion]) => ({ id: lid, who, text: t(lid), emotion })) }),
    ]),
  );
  const bundle = { story, scenes };
  built.set(key, bundle);
  return bundle;
}

export const fixtureInfo = (id: FixtureId) => {
  const { native, mode, poster, seconds } = SPECS[id];
  return { id, native, mode, poster, seconds };
};

export function matchFixture(idea: string, mode: Mode): FixtureId | null {
  return FIXTURE_IDS.find((id) => SPECS[id].mode === mode && SPECS[id].match.test(idea)) ?? null;
}

/**
 * Recorded with Bulbul v4 Flash (scripts/record-showcases.mjs). Others play with captions.
 * Languages with recorded showcase voices; scripts/record-showcases.mjs keeps this list.
 */
const VOICED = voiced as Lang[];
/**
 * The exact files that shipped, written by scripts/audio-manifest.mjs. A line that is
 * not in it is never requested: before, a recording that did not ship made the page ask
 * for the file anyway, get a 404, and report "Sound unavailable" for the whole story.
 */
const FILES = manifest as Record<string, Record<string, string[]>>;
export function audioUrl(id: FixtureId, lang: Lang, lineId: string): string | null {
  if (!VOICED.includes(lang)) return null;
  return FILES[id]?.[lang]?.includes(lineId) ? `/audio/${id}/${lang}/${lineId}.mp3` : null;
}

/** The sample page behind the drill. Boxes are fractions of the page. */
export const SAMPLE_PAGE: Extraction = ExtractionSchema.parse({
  id: "spill",
  sample: true,
  page: {
    number: 1,
    aspect: 0.74,
    blocks: [
      { text: "Workshop safety card 7", box: [0.09, 0.07, 0.82, 0.07], style: "title" },
      { text: "Acid spill", box: [0.09, 0.155, 0.5, 0.05], style: "heading" },
      { text: "Use this card when acid is on the floor in any bay.", box: [0.09, 0.225, 0.82, 0.07], style: "body" },
      { text: "1. Stop work and warn everyone nearby.", box: [0.09, 0.33, 0.82, 0.1], style: "rule" },
      { text: "2. Put on gloves and goggles before you go near the spill.", box: [0.09, 0.46, 0.82, 0.1], style: "rule" },
      { text: "3. Cover the spill with the absorbent kit. Never use water.", box: [0.09, 0.59, 0.82, 0.1], style: "rule" },
      { text: "Keep the kit next to the bay door.", box: [0.09, 0.735, 0.82, 0.05], style: "body" },
      { text: "Ask your supervisor if you are not sure.", box: [0.09, 0.8, 0.82, 0.05], style: "body" },
    ],
  },
  rules: [
    { id: "rule-1", text: "Stop work and warn everyone nearby.", page: 1, box: [0.09, 0.33, 0.82, 0.1] },
    { id: "rule-2", text: "Put on gloves and goggles before you go near the spill.", page: 1, box: [0.09, 0.46, 0.82, 0.1] },
    { id: "rule-3", text: "Cover the spill with the absorbent kit. Never use water.", page: 1, box: [0.09, 0.59, 0.82, 0.1] },
  ],
});
