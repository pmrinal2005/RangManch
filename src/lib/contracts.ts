/**
 * Every shape that crosses the network is described here.
 * The client validates each response with these schemas and then runs the
 * reference checks at the bottom of the file, so a bad ID never reaches draw().
 */
import { z } from "zod";

export const LANG_CODES = ["hi", "bn", "ta", "te", "mr", "gu", "kn", "ml", "pa", "or", "en"] as const;
export const LangSchema = z.enum(LANG_CODES);
export type Lang = z.infer<typeof LangSchema>;

export const ModeSchema = z.enum(["open", "drill"]);
export type Mode = z.infer<typeof ModeSchema>;

const Id = z.string().regex(/^[a-z0-9][a-z0-9-]{0,40}$/i);
const Hex = z.string().regex(/^#[0-9a-f]{6}$/i);

export const PALETTE_KEYS = ["primary", "secondary", "accent", "sky", "ground", "ink", "light"] as const;
export type PaletteKey = (typeof PALETTE_KEYS)[number];
export const PaletteSchema = z.object({
  primary: Hex,
  secondary: Hex,
  accent: Hex,
  sky: Hex,
  ground: Hex,
  ink: Hex,
  light: Hex,
});
export type Palette = z.infer<typeof PaletteSchema>;

/* ---------- drawings: data only, never markup ---------- */

const Paint = z.union([z.enum(PALETTE_KEYS), Hex, z.literal("none")]);
const Num = z.number().min(-2000).max(2000);
const paint = { fill: Paint.optional(), stroke: Paint.optional(), sw: z.number().min(0).max(24).optional() };
/** Path data may only contain SVG path letters and numbers. */
const PathData = z
  .string()
  .max(4000)
  .regex(/^[MmLlHhVvCcSsQqTtAaZz0-9\s,.\-+eE]+$/);

export const ShapeSchema = z.discriminatedUnion("t", [
  z.object({ t: z.literal("path"), d: PathData, ...paint }),
  z.object({ t: z.literal("circle"), x: Num, y: Num, r: Num.positive(), ...paint }),
  z.object({ t: z.literal("ellipse"), x: Num, y: Num, rx: Num.positive(), ry: Num.positive(), rot: Num.optional(), ...paint }),
  z.object({
    t: z.literal("rect"),
    x: Num,
    y: Num,
    w: Num.positive(),
    h: Num.positive(),
    r: Num.nonnegative().optional(),
    ...paint,
  }),
]);
export type Shape = z.infer<typeof ShapeSchema>;

export const MotionSchema = z.enum(["idle", "sway", "spin", "swing", "bob", "blink"]);
export type Motion = z.infer<typeof MotionSchema>;

export const PartSchema = z.object({
  id: Id,
  z: z.number(),
  motion: MotionSchema.default("idle"),
  pivot: z.tuple([Num, Num]).default([0, 0]),
  amp: z.number().min(0).max(4).default(1),
  shapes: z.array(ShapeSchema).min(1).max(40),
});
export type Part = z.infer<typeof PartSchema>;

export const EmotionSchema = z.enum(["neutral", "happy", "worried", "surprised"]);
export type Emotion = z.infer<typeof EmotionSchema>;

export const AssetSchema = z.object({
  id: Id,
  name: z.string().min(1).max(60),
  w: Num.positive(),
  h: Num.positive(),
  parts: z.array(PartSchema).min(1).max(40),
  face: z
    .object({
      part: Id,
      eyes: z.array(z.object({ x: Num, y: Num, r: Num.positive() })).min(1).max(2),
      mouth: z.object({ x: Num, y: Num, w: Num.positive(), kind: z.enum(["mouth", "beak"]) }),
      brows: z.boolean().default(false),
    })
    .optional(),
  /** This subject's own colours, used instead of the story palette. Older drawings have none. */
  colors: PaletteSchema.partial().optional(),
  /** Safety equipment is drawn by hand and reviewed, never generated. */
  reviewed: z.boolean().default(false),
});
export type Asset = z.infer<typeof AssetSchema>;

/* ---------- story ---------- */

export const BACKDROPS = ["stage", "bazaar", "slope", "fair", "rain", "home", "rooftop", "workshop"] as const;
export const BackdropSchema = z.enum(BACKDROPS);
export type Backdrop = z.infer<typeof BackdropSchema>;

export const SLOTS = ["scene-1", "scene-2", "scene-3", "question", "ending-1", "ending-2"] as const;
export const SlotSchema = z.enum(SLOTS);
export type Slot = z.infer<typeof SlotSchema>;

export const LineSchema = z.object({
  id: Id,
  who: Id, // an entity id, or "narrator"
  text: z.string().min(1).max(240),
  emotion: EmotionSchema.default("neutral"),
  /** Drill only: the rule this line reads out. */
  sourcePath: Id.optional(),
});
export type Line = z.infer<typeof LineSchema>;

export const PlacementSchema = z.object({
  ref: Id,
  x: Num,
  y: Num,
  scale: z.number().min(0.05).max(5),
  flip: z.boolean().default(false),
  z: z.number().default(0),
  rot: z.number().min(-180).max(180).default(0),
  emotion: EmotionSchema.default("neutral"),
  enter: z.enum(["none", "left", "right"]).default("none"),
  /** Horizontal drift across the scene, in stage units. */
  travel: z.number().min(-400).max(400).default(0),
});
export type Placement = z.infer<typeof PlacementSchema>;

/** A story-matched backdrop: flat shapes on the 360 x 640 stage. Data only, like a drawing. */
const Layer = z.array(ShapeSchema).max(40);
export const PaintingSchema = z.object({
  id: Id,
  sky: Hex,
  ground: Hex,
  horizon: Num,
  celestial: Layer,
  far: Layer,
  mid: Layer,
  floor: Layer,
});
export type Painting = z.infer<typeof PaintingSchema>;

/** The actual place of a creative story's scene, in English, for the painter. */
export const SettingSchema = z.object({ key: Id, text: z.string().min(1).max(200) });
export type Setting = z.infer<typeof SettingSchema>;

export const SceneSchema = z.object({
  id: Id,
  slot: SlotSchema,
  backdrop: BackdropSchema,
  place: z.array(PlacementSchema).max(12),
  focus: Id.optional(),
  lines: z.array(LineSchema).max(12),
  /** Drill only: which extracted rule this scene comes from. */
  sourcePath: Id.optional(),
  /** Drill only: the page gives no consequence, so we do not invent one. */
  noConsequence: z.boolean().default(false),
  /** The emotional beat, when the writer named one. */
  mood: z.string().max(12).optional(),
  setting: SettingSchema.optional(),
  /** Added in the browser once painted. Until then, and if it fails, `backdrop` is shown. */
  painting: PaintingSchema.optional(),
});
export type Scene = z.infer<typeof SceneSchema>;

export const EntitySchema = z.object({
  id: Id,
  name: z.string().min(1).max(60),
  /** The name in the story language. This is the one people see. */
  nameLocal: z.string().min(1).max(60),
  assetId: Id,
  hero: z.boolean(),
});
export type Entity = z.infer<typeof EntitySchema>;

export const VERDICTS = ["safe", "unsafe"] as const;
export const VerdictSchema = z.enum(VERDICTS);
export type Verdict = z.infer<typeof VerdictSchema>;

export const StorySchema = z.object({
  id: Id,
  mode: ModeSchema,
  language: LangSchema,
  title: z.string().min(1).max(80),
  brief: z.string().min(1).max(240),
  palette: PaletteSchema,
  entities: z.array(EntitySchema).min(1).max(18),
  question: z.object({
    asker: Id,
    lineId: Id,
    text: z.string().min(1).max(200),
    reaskId: Id,
    reask: z.string().min(1).max(200),
    /**
     * Both labels are in the story language. The interface shows them in a
     * random order, styled the same, and never hints at which one is which.
     */
    safeLabel: z.string().min(1).max(60),
    unsafeLabel: z.string().min(1).max(60),
  }),
});
export type Story = z.infer<typeof StorySchema>;

/* ---------- document extraction ---------- */

const Box = z.tuple([z.number().min(0).max(1), z.number().min(0).max(1), z.number().min(0).max(1), z.number().min(0).max(1)]);
export type PageBox = z.infer<typeof Box>;
export const ExtractionSchema = z.object({
  id: Id,
  /** True when the page shown is our sample and not the uploaded one. */
  sample: z.boolean(),
  page: z.object({
    number: z.number().int().positive(),
    aspect: z.number().positive(), // width / height
    blocks: z.array(z.object({ text: z.string().max(400), box: Box, style: z.enum(["title", "heading", "body", "rule"]) })).max(60),
  }),
  rules: z.array(z.object({ id: Id, text: z.string().min(1).max(400), page: z.number().int().positive(), box: Box })).max(12), // empty when the page has no rules
});
export type Extraction = z.infer<typeof ExtractionSchema>;

/* ---------- responses ---------- */

const Remaining = z.number().int().min(0);

export const StatusResponse = z.object({
  remainingStories: Remaining,
  storiesPerDay: z.number().int().positive().default(3),
  /** Which product does each job. Only wired-in products may be listed. */
  products: z.record(z.string(), z.string()),
  sample: z.boolean(),
});
export type Status = z.infer<typeof StatusResponse>;

export const BriefResponse = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("ok"),
    storyId: Id,
    language: LangSchema,
    title: z.string().min(1),
    brief: z.string().min(1),
    remainingStories: Remaining,
    /** True when a sample story stands in for the idea. The UI says so. */
    sample: z.boolean().default(false),
    /** How many choices the story has. Samples have one. */
    chapters: z.number().int().min(1).max(4).default(1),
  }),
  z.object({ status: z.literal("unsuitable") }),
  z.object({ status: z.literal("unheard") }),
  /** No Sarvam key on the server or from the visitor: nothing can be written. */
  z.object({ status: z.literal("nokey") }),
]);
export const SpineResponse = z.object({ story: StorySchema });
export const ScenesResponse = z.object({ scenes: z.array(SceneSchema).min(1) });
export const AssetResponse = z.object({ asset: AssetSchema });
export const BackdropResponse = z.object({ painting: PaintingSchema });
export const ClefResponse = z.object({ ok: z.boolean() });
export const TtsResponse = z.object({
  lineId: Id,
  mime: z.string(),
  audioBase64: z.string().optional(),
  url: z
    .string()
    .regex(/^\/audio\/[a-z0-9/-]+\.mp3$/i)
    .optional(),
});
export const AnswerResponse = z.object({
  verdict: z.enum(["safe", "unsafe", "unclear"]),
  heardEnglish: z.string().max(300).nullable(),
});
export type Answer = z.infer<typeof AnswerResponse>;
export const TranslateResponse = z.object({ story: StorySchema, scenes: z.array(SceneSchema), chapters: z.array(StorySchema).optional() });
export const ChapterResponse = z.object({ story: StorySchema, scenes: z.array(SceneSchema).min(2) });
/** What the server makes of a listener's own twist. */
export const TwistResponse = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("ok"),
    step: z.string().regex(/^[a-r]$/),
    verdict: VerdictSchema,
    /** Drill: how the action stands against the page. */
    rating: z.enum(["safe", "caution", "risky"]),
    story: StorySchema,
    /** Three scenes and a question for the next chapter, or the two ending scenes. */
    scenes: z.array(SceneSchema).min(2),
    last: z.boolean(),
  }),
  z.object({ status: z.literal("unsuitable") }),
  /** The words held no action or idea: nothing was judged or written. */
  z.object({ status: z.literal("unanswered") }),
]);
export const HeardResponse = z.object({ text: z.string().max(300) });

export const ExtractResponse = z.object({ extraction: ExtractionSchema });

/* ---------- ID reference checks ---------- */

export function checkStoryRefs(story: Story): string[] {
  const problems: string[] = [];
  const ids = new Set(story.entities.map((c) => c.id));
  if (ids.size !== story.entities.length) problems.push("entities: duplicate id");
  if (!ids.has(story.question.asker)) problems.push(`question.asker: ${story.question.asker}`);
  if (story.entities.filter((c) => c.hero).length > 3) problems.push("entities: more than 3 heroes");
  return problems;
}

export function checkSceneRefs(story: Story, scene: Scene): string[] {
  const ids = new Set(story.entities.map((c) => c.id));
  const problems: string[] = [];
  for (const p of scene.place) if (!ids.has(p.ref)) problems.push(`${scene.id}.place: ${p.ref}`);
  for (const l of scene.lines) if (l.who !== "narrator" && !ids.has(l.who)) problems.push(`${scene.id}.lines: ${l.who}`);
  if (scene.focus && !ids.has(scene.focus)) problems.push(`${scene.id}.focus: ${scene.focus}`);
  return problems;
}

export function checkAssetRefs(asset: Asset): string[] {
  if (asset.face && !asset.parts.some((p) => p.id === asset.face?.part)) return [`${asset.id}.face.part: ${asset.face.part}`];
  return [];
}
