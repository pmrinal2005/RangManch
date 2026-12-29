/**
 * Story generation: Call A (frozen spine + entities + scene 1), Call B1
 * (scenes 2 and 3) and Call B2 (both endings). B1 and B2 may not add entities.
 */
import { z } from "zod";
import {
  BackdropSchema,
  EmotionSchema,
  SceneSchema,
  StorySchema,
  type Extraction,
  type Lang,
  type Scene,
  type Slot,
  type Story,
  type Verdict,
} from "@/lib/contracts";
import { ASPECTS, isWide, LENGTH_PLAN, MAX_CAST, type AspectId, type Length } from "@/lib/format";
import { ACTIONS, compilePlacements, RELATIONS, type Body } from "@/lib/story/compile";
import { placeKey } from "@/lib/story/setting";
import { speciesHeight } from "@/lib/story/species";
import { cleanConfusables } from "./clef";
import { judgeAnswer } from "./judge";
import { endingLines, fixedIn, LINE_LETTERS, ruleLines, ruleQuiz, type DrillLine } from "./drillScript";
import { rigFor } from "./people";
import { PERSONAS } from "./voices";
import { MOODS } from "@/lib/story/mood";
import { chatJson, decide, STORY_MODEL, translate, type Key } from "./sarvam";
import { cacheGet, cachePut, hashOf, patchSession, QuotaExhausted, reserveCredits } from "./store";

const PROMPT_VERSION = "story-v7";

export const LANG_NAMES: Record<Lang, string> = {
  hi: "Hindi (Devanagari script)",
  bn: "Bengali (Bengali script)",
  ta: "Tamil (Tamil script)",
  te: "Telugu (Telugu script)",
  mr: "Marathi (Devanagari script)",
  gu: "Gujarati (Gujarati script)",
  kn: "Kannada (Kannada script)",
  ml: "Malayalam (Malayalam script)",
  pa: "Punjabi (Gurmukhi script)",
  or: "Odia (Odia script)",
  en: "English",
};

const PALETTES = [
  { primary: "#1F8A8C", secondary: "#F2A03D", accent: "#D9456F", sky: "#FBE3B5", ground: "#E0A868", ink: "#2A1B3D", light: "#FFF8EA" },
  { primary: "#8A9BC4", secondary: "#F2C14E", accent: "#E4572E", sky: "#BFE3F2", ground: "#5E8C61", ink: "#1D2340", light: "#FDF6E3" },
  { primary: "#E4483B", secondary: "#F7B538", accent: "#3C7F86", sky: "#CDE9F6", ground: "#D98E5F", ink: "#2B2A3A", light: "#FFFDF5" },
  { primary: "#4C9A57", secondary: "#F29E4C", accent: "#6C5CE7", sky: "#D7ECFF", ground: "#B98352", ink: "#23212C", light: "#FFFBEF" },
];

export const STAGE_HEIGHT = { small: 76, medium: 138, large: 215 } as const;

/* ---------- model-facing schemas ---------- */

const text = z.string();
export const Sem = z.object({
  // A stray word in a staging field must not cost the whole scene.
  backdrop: BackdropSchema.catch("stage"),
  actors: z.array(z.object({ id: text, action: z.enum(ACTIONS).catch("idle"), mood: EmotionSchema.catch("neutral") })),
  relations: z.array(z.object({ a: text, type: z.enum(RELATIONS).catch("beside"), b: text })).catch([]),
  focus: text.catch("wide"),
  lines: z.array(z.object({ speakerId: text, text: text })),
  sourcePath: text.catch(""),
  /** Creative stories: the actual place, in English, for the backdrop painter. */
  setting: z.string().optional().catch(undefined),
  /** The emotional beat, for light and ambient sound. */
  mood: z.enum(MOODS).optional().catch(undefined),
});
/** `rule` is set by the drill script, never asked of the model. */
export type Semantic = Omit<z.infer<typeof Sem>, "lines"> & { lines: DrillLine[] };

export const EntityPlan = z.object({
  id: text,
  kind: z.enum(["human", "creature", "object"]),
  hero: z.boolean(),
  size: z.enum(["small", "medium", "large"]).catch("medium"),
  gender: z.enum(["female", "male", "neutral"]).catch("neutral"),
  age: z.enum(["adult", "child"]).catch("adult"),
  nameEn: text,
  nameLocal: text,
  /** How this character speaks, for its voice. */
  persona: z.enum(PERSONAS).optional().catch(undefined),
  descriptionEn: text,
  confusablesEn: z.array(text),
  /** Only a colour the idea itself asked for ("a blue elephant"). */
  color: z.string().optional().catch(undefined),
});
export type PlannedEntity = z.infer<typeof EntityPlan>;

const Question = z.object({ speakerId: text, text: text, reask: text, safeLabel: text, unsafeLabel: text, questionEn: text, ruleEn: text, sourcePath: text.catch("") });

const Spine = z.object({
  title: text,
  brief: text,
  entities: z.array(EntityPlan),
  beatsEn: z.array(text),
  question: Question,
  endingsEn: z.object({ safe: text, unsafe: text }),
  scene1: Sem,
});
export type SpineData = z.infer<typeof Spine>;

/** A later chapter of a longer story, written after the listener's choice. */
const Chapter = z.object({
  entities: z.array(EntityPlan).catch([]),
  scenes: z.array(Sem),
  question: Question,
  endingsEn: z.object({ safe: text, unsafe: text }),
});
export type Act = z.infer<typeof Chapter>;
const Middle = z.object({ scenes: z.array(Sem) });
const Endings = z.object({ safe: z.array(Sem), unsafe: z.array(Sem) });
export type EndingsData = z.infer<typeof Endings>;

export interface Session {
  mode: "open" | "drill";
  idea: string;
  language: Lang;
  title: string;
  brief: string;
  extraction?: Extraction;
  consequences?: Record<string, string>;
  /** Drill: the supporting line printed with a rule. */
  details?: Record<string, string>;
  spine?: SpineData;
  middle?: Semantic[];
  endings?: EndingsData;
  i18n?: Partial<Record<Lang, Record<string, string>>>;
  /** Project setup. Missing means the original short 9:16 story. */
  aspect?: AspectId;
  length?: Length;
}

/** BACKDROP_MODE=preset switches painted backdrops off without a code change. */
export const paintingOn = () => process.env.BACKDROP_MODE?.trim().toLowerCase() !== "preset";

/**
 * Tells the writer what shape it is composing for, and in a creative story,
 * what the painter and the illustrator need. A 9:16 drill adds nothing.
 */
export function staging(session: Session): string {
  const id = session.aspect ?? "9:16";
  const canvas =
    id === "9:16"
      ? ""
      : `\n- CANVAS: the picture is ${ASPECTS[id].phrase}. ${
          isWide(id)
            ? "Compose for its width: set actors side by side, let them travel across with move_to, and do not stack more than two with on or above."
            : "Compose for a taller picture: at most 3 actors side by side."
        }`;
  if (session.mode !== "open") return canvas;
  const cast = `\n- entities: descriptionEn gives each animal or thing its own natural colour and body shape. color is "" unless the idea itself gives that thing an unusual colour (a blue elephant), then that colour in English.`;
  if (!paintingOn()) return canvas + cast;
  const places = [...new Set([session.spine?.scene1, ...(session.middle ?? [])].map((s) => s?.setting?.trim()).filter(Boolean))];
  const painted = places.length ? ` Places already shown: ${places.map((p) => JSON.stringify(p)).join(", ")}; when a scene returns to one, copy its words exactly.` : "";
  return `${canvas}${cast}\n- setting: every scene also has "setting", the actual place the idea implies, in plain visual English of 4 to 14 words naming its landmarks (for example "a thick jungle with tall trees, vines and a pond"). No people or animals in it. Use exactly the same words while the story stays in one place, and at most 3 different places. backdrop is the closest of the listed ones.${painted}`;
}

/** Strict mode wants plain structure; length and range rules are checked here by zod instead. */
function strictSchema(schema: z.ZodType, omit: string[] = []): Record<string, unknown> {
  const clean = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(clean);
    if (!v || typeof v !== "object") return v;
    return Object.fromEntries(Object.entries(v).filter(([k]) => k !== "$schema" && k !== "default" && !omit.includes(k)).map(([k, x]) => [k, clean(x)]));
  };
  return clean(z.toJSONSchema(schema)) as Record<string, unknown>;
}

/** Cache, reserve, call, validate. One retry with a smaller request, then give up. */
export async function generate<T>(key: Key, name: string, schema: z.ZodType<T>, system: string, user: string, check: (v: T) => string | null, maxTokens = 2800): Promise<T> {
  const hash = hashOf(STORY_MODEL, PROMPT_VERSION, { name }, [system, user]);
  const hit = await cacheGet<T>(hash);
  if (hit) return hit;
  // Fields the prompt does not ask for stay out of it: drills read exactly as before.
  const omit = [...(system.includes('has "setting"') ? [] : ["setting"]), ...(system.includes('color is ""') ? [] : ["color"])];
  let problem = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    await reserveCredits(key.own, 0.12);
    try {
      const raw = await chatJson(key, {
        model: STORY_MODEL,
        name,
        system,
        user: attempt ? `${user}\n\nYour last answer was rejected: ${problem}. Keep every line short.` : user,
        schema: strictSchema(schema, omit),
        format: "object",
        // Good answers use 600-1500 tokens; a lower cap ends a runaway sooner.
        maxTokens,
        temperature: attempt ? 0.3 : 0.5,
      });
      const value = schema.parse(raw);
      const issue = check(value);
      if (issue) throw new Error(issue);
      await cachePut(hash, name, value);
      return value;
    } catch (e) {
      // Errors from the service itself (quota, key, rate) go straight up.
      if (e && typeof e === "object" && ("status" in e || (e as Error).constructor.name === "QuotaExhausted")) throw e;
      problem = (e instanceof Error ? e.message : String(e)).slice(0, 300);
      console.warn(`[rangmanch] ${name} attempt ${attempt + 1} rejected: ${problem}`);
    }
  }
  throw new Error(`${name}: ${problem}`);
}

const SCRIPTS: Record<Lang, RegExp> = {
  hi: /[\u0900-\u097f]/, mr: /[\u0900-\u097f]/, bn: /[\u0980-\u09ff]/, pa: /[\u0a00-\u0a7f]/, gu: /[\u0a80-\u0aff]/, or: /[\u0b00-\u0b7f]/,
  ta: /[\u0b80-\u0bff]/, te: /[\u0c00-\u0c7f]/, kn: /[\u0c80-\u0cff]/, ml: /[\u0d00-\u0d7f]/, en: /[a-z]/i,
};
/** Seen live: a Tamil story whose question and both buttons came back in English. */
export const wrongLanguage = (lang: Lang, strings: string[]) =>
  strings.some((t) => !SCRIPTS[lang].test(t)) ? `everything people read or hear must be written in ${LANG_NAMES[lang]}` : null;

export function checkScene(s: Semantic, ids: Set<string>, lang: Lang): string | null {
  for (const a of s.actors) if (!ids.has(a.id)) return `unknown actor ${a.id}`;
  for (const l of s.lines) if (l.speakerId !== "narrator" && !ids.has(l.speakerId)) return `unknown speaker ${l.speakerId}`;
  if (!s.lines.length || s.lines.length > 3) return "each scene needs 1 to 3 lines";
  if (s.lines.some((l) => !l.text.trim() || l.text.length > 220)) return "a line is empty or too long";
  return wrongLanguage(lang, s.lines.map((l) => l.text));
}

export const base = (lang: Lang) => `You write very short storybook scenes for an animated stage. Audience: children, families and frontline workers. Warm, concrete, never frightening or graphic.

LANGUAGE: every field without "En" in its name that people read or hear (title, brief, nameLocal, text, reask, safeLabel, unsafeLabel) is written directly in ${LANG_NAMES[lang]}. Fields ending in En are English.

SCENES
- actors: who is on stage (entity ids only). action is one of enter, exit, move_to, jump, fly, shake, grow, spin, idle. mood: neutral, happy, worried, surprised.
- relations: how actors are arranged, as {a,type,b} with type on, under, inside, beside, behind, above, holding, riding. "a riding b" means a sits on b; "a holding b" means b is in a's hand. Use only relations the scene needs.
- focus: one entity id, or "wide".
- backdrop: one of stage, bazaar, slope, fair, rain, home, rooftop, workshop.
- lines: 1 or 2 per scene, at most 90 characters each. speakerId is an entity id or "narrator".
- mood: the scene's beat, one of warm, curious, tense, rainy, market, calm, alert.
- entities also take persona, how they speak: playful, calm, booming, urgent, gentle or wise.
- sourcePath: "" unless a rules list is given, then the id of the rule the scene shows.`;

/** Matches only when the whole name ends in a word for a person ("school child", not "police dog"). */
export const PERSON =
  /(^|\s)(child|kid|boy|girl|man|woman|mother|father|parent|grandmother|grandfather|teacher|student|nurse|doctor|farmer|worker|vendor|shopkeeper|driver|neighbou?r|villager|mechanic|supervisor|trainee|engineer|officer)$/i;

/**
 * Repairs what needs no new model call: ids such as "bus_driver" become plain
 * words (with every reference following), and the hero count is brought to 1-3.
 */
export function tidy(v: SpineData): void {
  const names = new Map<string, string>();
  for (const [i, e] of v.entities.entries()) {
    if (names.has(e.id)) continue;
    const plain = e.id.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24);
    names.set(e.id, !plain || plain === "narrator" ? `e${i + 1}` : plain);
  }
  const rename = (id: string) => names.get(id) ?? id;
  // Too few look-alikes only weakens the blind test, so fill in plain ones.
  for (const e of v.entities) {
    const listed = cleanConfusables(e.nameEn ?? "", e.confusablesEn ?? []);
    const spare = cleanConfusables(e.nameEn ?? "", ["tree", "house", "toolbox", "chair", "fish", "kettle"]).filter((w) => !listed.includes(w));
    e.confusablesEn = [...listed, ...spare].slice(0, 4);
  }
  for (const e of v.entities) e.id = rename(e.id);
  for (const a of v.scene1.actors) a.id = rename(a.id);
  for (const r of v.scene1.relations) [r.a, r.b] = [rename(r.a), rename(r.b)];
  for (const l of v.scene1.lines) if (l.speakerId !== "narrator") l.speakerId = rename(l.speakerId);
  v.scene1.focus = rename(v.scene1.focus);
  v.question.speakerId = rename(v.question.speakerId);

  const onStage = v.scene1.actors.map((a) => a.id);
  let heroes = v.entities.filter((e) => e.hero);
  // Those in the first scene keep hero status first.
  if (heroes.length > 3) {
    const keep = new Set([...heroes].sort((a, b) => Number(onStage.includes(b.id)) - Number(onStage.includes(a.id))).slice(0, 3).map((e) => e.id));
    for (const e of v.entities) e.hero = keep.has(e.id);
  }
  // A "small" lead (a turtle, a sparrow) ends up hidden behind the caption.
  for (const e of v.entities) if (e.hero && e.kind === "creature" && e.size === "small") e.size = "medium";
  heroes = v.entities.filter((e) => e.hero);
  if (!heroes.some((e) => onStage.includes(e.id))) {
    const lead = v.entities.find((e) => onStage.includes(e.id));
    if (lead) {
      if (heroes.length === 3) heroes[2].hero = false;
      lead.hero = true;
    }
  }
  let first = 0;
  for (const id of onStage) {
    const e = v.entities.find((x) => x.id === id);
    if (e?.hero && ++first > 2) e.hero = false;
  }
  // "narrator" or a stray name as the asker: hand the question to someone on stage rather than plan again.
  if (!v.entities.some((e) => e.id === v.question.speakerId)) {
    const asker = v.entities.find((e) => e.hero && onStage.includes(e.id)) ?? v.entities[0];
    if (asker) v.question.speakerId = asker.id;
  }
}

export async function makeSpine(key: Key, session: Session): Promise<SpineData> {
  const lang = session.language;
  const rules = session.extraction?.rules ?? [];
  const plan = LENGTH_PLAN[session.length ?? "short"];
  const longer =
    plan.chapters > 1
      ? `\n- This is chapter 1 of ${plan.chapters} in a longer branching story. Do not resolve the story. The question is the first turning point: each choice must send the story a clearly different way. Build a broad world of at least 6 entities, with allies, obstacles and signature items.`
      : "";
  const system = `${base(lang)}${staging(session)}

TASK: plan the whole story, then write scene 1.
- entities: every person, creature and object that will ever appear, including in both endings. Whoever and whatever the idea names is in the list and keeps the role the idea gives it. At most ${plan.cast}. ${plan.chapters > 1 ? "Later chapters may add a few more." : "Later calls cannot add any."}
- kind: "human" for every person (child, parent, nurse, farmer, shopkeeper), "creature" for animals and imaginary beings, "object" for things. age is "child" for children.
- nameEn: the common English noun for what it is (for example "peacock", "child", "bicycle"). nameLocal: the same name written in the story's language and script.
- At most 3 with hero=true; 1 or 2 of the heroes appear in scene1. Backdrops are not entities.
- id: short lowercase English word. descriptionEn: what it looks like, concrete and drawable. confusablesEn: exactly 4 clearly different things a drawing of it could be mistaken for; never a synonym, breed, kind or young of the same thing (for "dog" not "puppy"), and never a same-family silhouette cousin (not "turkey" for peacock, "banjo" for sitar, "cup" for bucket, "vase" for clay pot, "goat" for buffalo, "rhinoceros" for elephant). size: small (hand-held), medium (person-sized), large (vehicle, tree, big animal).
- beatsEn: exactly 3 one-sentence beats. Beat 3 ends in a clear dilemma.
- question: a character (speakerId) asks the listener what to do after scene 3. text is the question and names the actual dilemma (never only "what should we do?"), reask a gentler second try. safeLabel and unsafeLabel are two short button answers (under 40 characters) to exactly the question in text: its two choices, in equal tone, neither hinting which is wise. ruleEn states what makes an answer safe. safeLabel must be what a careful adult would truly advise in real life for this exact situation, and unsafeLabel must be genuinely riskier or unkinder: check the physics and the danger before assigning them (moving a pan OFF a flame is safe, not unsafe). Never offer two equally safe choices.
- endingsEn: what happens after a safe and after an unsafe answer. The unsafe ending is gentle: a mishap and a lesson, nobody is badly hurt.${longer}${
    rules.length
      ? `

SAFETY DRILL: the page may be a safety sheet or any other lesson (grammar, health, procedure). Use ONLY the facts in the rules below. Do not invent hazards, injuries, numbers or procedures. Entities are only people and items that belong to the page's own subject (a grammar lesson has a teacher, pupils and classroom things, not dangers): no magical, talking-object or imaginary characters. The narrator reads the rules aloud from the page itself, so give each scene one very short line. question tests exactly one rule, named by question.sourcePath: text gives one concrete case of that rule and asks which is right; safeLabel is the answer that follows the rule and unsafeLabel is the answer that breaks it. Keep the case plain and correct, one that cannot contradict itself (for a writing or grammar rule, offer two short versions of a sentence). The two answers are spoken aloud, so they must differ in words, never only in capitals or punctuation. Prefer a rule that states a consequence. If a rule states no consequence, the unsafe ending says only to stop and check the rule.`
      : ""
  }`;
  const user = rules.length
    ? `Rules from the page (verbatim):\n${rules.map((r) => `${r.id}: ${r.text}${session.consequences?.[r.id] ? ` [stated consequence: ${session.consequences[r.id]}]` : " [no consequence stated]"}`).join("\n")}`
    : `The idea, in the speaker's own words:\n${session.idea}`;

  const spine = await generate(key, "spine", Spine, system, user, (v) => {
    tidy(v);
    // The model sometimes lists a character twice; keeping the first is enough.
    v.entities = v.entities.filter((e, i) => v.entities.findIndex((o) => o.id === e.id) === i).slice(0, plan.cast);
    const ids = new Set(v.entities.map((e) => e.id));
    if (!v.entities.length) return `1 to ${plan.cast} entities`;
    if (ids.has("narrator")) return "narrator is not an entity";
    if (v.entities.some((e) => !/^[a-z0-9][a-z0-9-]{0,30}$/i.test(e.id))) return "ids must be short plain words";
    const heroes = v.entities.filter((e) => e.hero).map((e) => e.id);
    const first = v.scene1.actors.filter((a) => heroes.includes(a.id)).length;
    if (first < 1 || first > 2) return "scene1 needs 1 or 2 heroes";
    if (!ids.has(v.question.speakerId)) return "question.speakerId is not an entity";
    const q = v.question;
    return wrongLanguage(lang, [q.text, q.reask, q.safeLabel, q.unsafeLabel]) ?? checkScene(v.scene1, ids, lang);
  }, plan.cast > 8 ? 4200 : 2800);
  // Backstop: a person tagged as a creature would be drawn by the model instead of the reviewed rig.
  // In an English story the model sometimes writes name tags in another script.
  if (session.mode === "drill") readRules(session, spine.scene1, ruleLines(session, lang, 0));
  const asked = askedRule(session, spine.question.sourcePath);
  return {
    ...spine,
    // A drill answer is judged against the page's own words, not the model's summary of them.
    question: asked ? { ...spine.question, sourcePath: asked.id, ruleEn: ruleEnOf(session, asked) } : spine.question,
    entities: spine.entities.map((e) => ({
      ...e,
      kind: PERSON.test(e.nameEn.trim()) ? ("human" as const) : e.kind,
      nameLocal: lang === "en" ? e.nameEn.charAt(0).toUpperCase() + e.nameEn.slice(1) : e.nameLocal,
    })),
  };
}

/** What a drill answer is marked against: the asked rule's own words, and nothing else on the page. */
const ruleEnOf = (session: Session, rule: { id: string; text: string }) =>
  `A safe answer follows this rule from the page, word for word: "${rule.text}"${session.details?.[rule.id] ? ` The page explains it: "${session.details[rule.id]}"` : ""}`;

/** The rules exactly as read from the page. Every drill call gets them: a scene cannot follow facts it was not shown. */
export function rulesBlock(session: Session): string {
  const rules = session.extraction?.rules ?? [];
  if (!rules.length) return "";
  return `Rules from the page (verbatim):\n${rules.map((r) => `${r.id}: ${r.text}${session.consequences?.[r.id] ? ` [stated consequence: ${session.consequences[r.id]}]` : " [no consequence stated]"}`).join("\n")}`;
}

export const askedRule = (session: Session, sourcePath: string) => {
  const rules = session.extraction?.rules ?? [];
  return rules.find((r) => r.id === sourcePath) ?? rules.find((r) => session.consequences?.[r.id]) ?? rules[0];
};

/** Drill: what is heard comes from the page (see drillScript); the written scene keeps only the pictures. */
function readRules(session: Session, scene: Semantic, lines: DrillLine[]): void {
  scene.lines = lines;
  // A scene with no rule left to read points at none, rather than at rule 1.
  scene.sourcePath = lines.find((l) => l.rule)?.rule ?? "";
}

const DRILL_TASK = " This is a safety drill: use ONLY the facts in the rules. Do not invent hazards, injuries, numbers or procedures. Unless a rule states that consequence, nobody slips, falls, burns or gets hurt: in the unsafe ending someone simply stops them and they check the rule together. Each scene names the rule it shows in sourcePath.";

/** Scenes written after the plan may not add to the cast: strangers leave, their lines go to the narrator. */
export function onlyCast(s: Semantic, ids: Set<string>): void {
  s.actors = s.actors.filter((a) => ids.has(a.id));
  for (const l of s.lines) if (!ids.has(l.speakerId)) l.speakerId = "narrator";
}

const frozen = (s: SpineData) =>
  JSON.stringify({ entities: s.entities.map((e) => ({ id: e.id, name: e.nameLocal, kind: e.kind })), beatsEn: s.beatsEn, question: s.question, endingsEn: s.endingsEn, scene1: s.scene1 });

const inflight = new Map<string, Promise<unknown>>();
function once<T>(k: string, job: () => Promise<T>): Promise<T> {
  let p = inflight.get(k) as Promise<T> | undefined;
  if (!p) {
    p = job().finally(() => inflight.delete(k));
    inflight.set(k, p);
  }
  return p;
}

export function middleScenes(key: Key, id: string, session: Session): Promise<Semantic[]> {
  if (session.middle) return Promise.resolve(session.middle);
  return once(`b1:${id}`, async () => {
    const spine = session.spine!;
    const ids = new Set(spine.entities.map((e) => e.id));
    const out = await generate(
      key,
      "middle",
      Middle,
      `${base(session.language)}${staging(session)}\n\nTASK: write scenes 2 and 3 (exactly 2 scenes) following the frozen plan. Do not add entities. Each scene moves the story on: never repeat a line from an earlier scene. Scene 3 leads into the question but does not ask or answer it.${session.mode === "drill" ? DRILL_TASK : ""}`,
      [rulesBlock(session), frozen(spine)].filter(Boolean).join("\n\n"),
      (v) => {
        // A scene too many is trimmed here rather than paid for again.
        v.scenes = v.scenes.slice(0, 2);
        v.scenes.forEach((s) => onlyCast(s, ids));
        // Seen live: scene 3 spoke the question, and then it was asked again.
        const asked = spine.question.text.trim().toLowerCase().replace(/[?.!।]+$/, "");
        for (const s of v.scenes) if (s.lines.length > 1) s.lines = s.lines.filter((l) => !l.text.toLowerCase().includes(asked));
        if (v.scenes.some((s) => s.lines.some((l) => l.text.toLowerCase().includes(asked)))) return "do not speak the question in scenes 2 or 3; lead up to it";
        return v.scenes.length !== 2 ? "exactly 2 scenes" : (v.scenes.map((s) => checkScene(s, ids, session.language)).find(Boolean) ?? null);
      },
    );
    if (session.mode === "drill") {
      out.scenes.forEach((s, i) => readRules(session, s, ruleLines(session, session.language, i + 1)));
    }
    await patchSession(id, { middle: out.scenes });
    return out.scenes;
  });
}

/** `field` and `history` are used by longer stories, where the endings follow one path through the chapters. */
export function endingScenes(key: Key, id: string, session: Session, field = "endings", history = ""): Promise<EndingsData> {
  if (session.endings) return Promise.resolve(session.endings);
  return once(`b2:${id}:${field}`, async () => {
    const spine = session.spine!;
    const ids = new Set(spine.entities.map((e) => e.id));
    const out = await generate(
      key,
      "endings",
      Endings,
      `${base(session.language)}${staging(session)}\n\nTASK: write both endings following the frozen plan: "safe" is exactly 2 scenes, "unsafe" is exactly 2 scenes. Do not add entities. Do not contradict the question or ruleEn.${session.mode === "drill" ? DRILL_TASK : ""}`,
      [rulesBlock(session), frozen(spine), history].filter(Boolean).join("\n\n"),
      (v) => {
        [v.safe, v.unsafe] = [v.safe.slice(0, 2), v.unsafe.slice(0, 2)];
        [...v.safe, ...v.unsafe].forEach((s) => onlyCast(s, ids));
        return v.safe.length !== 2 || v.unsafe.length !== 2 ? "2 scenes per ending" : ([...v.safe, ...v.unsafe].map((s) => checkScene(s, ids, session.language)).find(Boolean) ?? null);
      },
    );
    if (session.mode === "drill") drillEndings(session, out, askedRule(session, spine.question.sourcePath)?.id ?? "");
    await patchSession(id, { [field]: out });
    return out;
  });
}

/** Measured against live Prism: a bare "is this line free of..." question rejected the page's own stated consequence. */
const groundedQuestion = (line: string) =>
  `A storybook line is acceptable if it is a greeting, a feeling, a question, or repeats what the rules or their stated consequences say. It is not acceptable if it adds a new hazard, injury, number or safety procedure that they never mention. Is this line acceptable? Line: "${line}"`;

const Quiz = z.object({ text, reask: text, safeLabel: text, unsafeLabel: text, questionEn: text });

/**
 * The drill's question, written for the one asked rule and nothing else, then
 * proved: the marker that will judge the listener must accept the right button
 * and reject the wrong one. Otherwise a plain question naming the rule is used.
 */
export async function drillQuestion(key: Key, session: Session, spine: SpineData): Promise<void> {
  const rule = askedRule(session, spine.question.sourcePath)!;
  const lang = session.language;
  const ruleEn = ruleEnOf(session, rule);
  Object.assign(spine.question, { sourcePath: rule.id, ruleEn });
  const detail = session.details?.[rule.id];
  const consequence = session.consequences?.[rule.id];
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const q = await generate(
        key,
        "drill-question",
        Quiz,
        `You write one quiz question that checks whether someone understood ONE rule.\nLANGUAGE: text, reask, safeLabel and unsafeLabel are written directly in ${LANG_NAMES[lang]}. questionEn is the same question in English.\n- text: one short concrete everyday situation that this rule is about, then ask what you should do. Under 150 characters. Do not quote the rule and do not give the answer away.\n- reask: the same question, gentler. Under 150 characters.\n- safeLabel: the action that follows the rule. unsafeLabel: the action that breaks it. Each under 40 characters, clearly different words.\n- Use only what the rule says. Do not invent hazards, injuries or numbers.`,
        `Rule: "${rule.text}"${detail ? `\nThe page explains it: "${detail}"` : ""}${consequence ? `\nStated consequence: "${consequence}"` : ""}${attempt ? "\nWrite a simpler, more direct situation than usual." : ""}`,
        (v) => {
          if (v.text.length > 200 || v.reask.length > 200 || v.safeLabel.length > 60 || v.unsafeLabel.length > 60) return "too long";
          const heard = (label: string) => label.toLowerCase().replace(/[\s\p{P}]+/gu, "");
          if (heard(v.safeLabel) === heard(v.unsafeLabel)) return "the two labels must differ in words";
          return wrongLanguage(lang, [v.text, v.reask, v.safeLabel, v.unsafeLabel]);
        },
        700,
      );
      await reserveCredits(key.own, 0.02);
      const marked = { questionEn: q.questionEn, ruleEn, safeLabel: q.safeLabel, unsafeLabel: q.unsafeLabel };
      const [right, wrong] = [await judgeAnswer(key, marked, q.safeLabel), await judgeAnswer(key, marked, q.unsafeLabel)];
      if (right === "safe" && wrong !== "safe") {
        Object.assign(spine.question, q);
        spine.endingsEn = { safe: `They follow the rule: ${rule.text}`, unsafe: `They stop and check the rule: ${rule.text}` };
        return;
      }
      console.warn(`[rangmanch] drill question not provable (${right}/${wrong})`);
    } catch (e) {
      // Service errors go straight up; a badly written question falls back below.
      if (e && typeof e === "object" && ("status" in e || (e as Error).constructor.name === "QuotaExhausted")) throw e;
      break;
    }
  }
  const quiz = ruleQuiz(session, lang, rule.id);
  const named = (lead: string) => clip(`${lead} “${rule.text}”`, 200);
  Object.assign(spine.question, quiz, { text: named(quiz.text), reask: named(quiz.reask), questionEn: `Should we follow this rule or skip it? "${rule.text}"` });
}

/** Drill: the title card and the question are read aloud too, so they are held to the page as well. */
export async function checkPlanAgainstSource(key: Key, session: Session, spine: SpineData): Promise<void> {
  const rules = session.extraction?.rules ?? [];
  if (!rules.length) return;
  const parts = { brief: spine.brief, title: spine.title };
  await reserveCredits(key.own, 0.01);
  const answers = await decide(
    key,
    "sarvam-prism",
    { rules_verbatim: rules.map((r) => ({ id: r.id, text: r.text, consequence: session.consequences?.[r.id] ?? "" })) },
    Object.fromEntries(Object.entries(parts).map(([k, line]) => [k, { type: "noul" as const, instructions: groundedQuestion(line) }])),
  );
  const unsupported = (k: keyof typeof parts) => (answers[k]?.noul ?? 0) < 0.5;
  if (unsupported("title")) spine.title = session.title;
  if (unsupported("brief")) spine.brief = askedRule(session, spine.question.sourcePath)!.text.slice(0, 240);
  await drillQuestion(key, session, spine);
}

/** Drill endings: fixed lines and the page's own words. With no stated consequence, nobody is shown getting hurt. */
export function drillEndings(session: Session, endings: EndingsData, asked: string): void {
  for (const verdict of ["safe", "unsafe"] as const) {
    const lines = endingLines(session, session.language, verdict, asked);
    endings[verdict].forEach((s, i) => {
      s.lines = lines[i];
      s.sourcePath = asked;
      if (verdict === "unsafe" && !session.consequences?.[asked]) s.actors = s.actors.map((a) => ({ ...a, action: "idle" as const, mood: "neutral" as const }));
    });
  }
}

/* ---------- from plan to the client's contract ---------- */

const clip = (s: string, n: number) => (s.trim().length > n ? `${s.trim().slice(0, n - 1)}…` : s.trim() || "-");

/** Every string people read or hear, keyed, in the story's own language. */
function baseStrings(session: Session): Record<string, string> {
  const spine = session.spine!;
  const out: Record<string, string> = {
    // Keep the title the listener already saw on the card; a drill takes the plan's.
    title: session.mode === "drill" ? spine.title || session.title : session.title || spine.title,
    brief: spine.brief || session.brief,
    q: spine.question.text,
    re: spine.question.reask,
    safeLabel: spine.question.safeLabel,
    unsafeLabel: spine.question.unsafeLabel,
  };
  for (const e of spine.entities) out[`name:${e.id}`] = e.nameLocal;
  for (const [id, s] of Object.entries(semanticScenes(session))) s.lines.forEach((l, i) => (out[`${id}${LINE_LETTERS[i]}`] = l.text));
  return out;
}

export function semanticScenes(session: Session): Record<string, Semantic> {
  const out: Record<string, Semantic> = {};
  if (session.spine) out.s1 = session.spine.scene1;
  session.middle?.forEach((s, i) => (out[`s${i + 2}`] = s));
  for (const v of ["safe", "unsafe"] as const) session.endings?.[v].forEach((s, i) => (out[`${v}${i + 1}`] = s));
  return out;
}

/** Is each translation saying the same thing? Fails open: no check is better than no story. */
async function unfaithful(key: Key, pairs: [k: string, source: string, out: string][]): Promise<Set<string>> {
  if (!pairs.length) return new Set();
  try {
    await reserveCredits(key.own, 0.01);
    const answers = await decide(
      key,
      "sarvam-prism",
      "Each question gives a source line and its translation into another language.",
      Object.fromEntries(
        pairs.map(([, source, out], i) => [`t${i}`, { type: "noul" as const, instructions: `Is the translation correct? Natural rewording is fine; say no only if the meaning, a character, an object, an action or a negation changed. Source: "${source}" Translation: "${out}"` }]),
      ),
    );
    return new Set(pairs.filter((_, i) => (answers[`t${i}`]?.noul ?? 1) < 0.5).map(([k]) => k));
  } catch (e) {
    if (e instanceof QuotaExhausted) throw e;
    console.warn("[rangmanch] translation check skipped:", e instanceof Error ? e.message : e);
    return new Set();
  }
}

/** Strings in `lang`, translating with Sarvam Translate only what is missing. */
export async function stringsIn(key: Key, id: string, session: Session, lang: Lang, wanted?: (k: string) => boolean, field = "i18n"): Promise<Record<string, string>> {
  const source = baseStrings(session);
  if (lang === session.language) return source;
  const have = { ...(session.i18n?.[lang] ?? {}) };
  const missing = Object.keys(source).filter((k) => !have[k] && (!wanted || wanted(k)));
  const fresh: { k: string; input: string; out: string; hash: string }[] = [];
  const todo: string[] = [];

  for (const k of missing) {
    // Nothing to translate: the fixed drill line, and English names the plan already has.
    const entity = lang === "en" && k.startsWith("name:") ? session.spine!.entities.find((e) => `name:${e.id}` === k) : undefined;
    const fixed = session.mode === "drill" ? fixedIn(source[k], session.language, lang) : undefined;
    if (fixed) have[k] = fixed;
    else if (entity) have[k] = entity.nameEn.charAt(0).toUpperCase() + entity.nameEn.slice(1);
    else todo.push(k);
  }

  for (let i = 0; i < todo.length; i += 8) {
    await Promise.all(
      todo.slice(i, i + 8).map(async (k) => {
        const input = source[k];
        const hash = hashOf("sarvam-translate:v1", "t2", [session.language, lang], input);
        const hit = await cacheGet<string>(hash);
        if (hit) return void (have[k] = hit);
        await reserveCredits(key.own, Math.max(0.01, (input.length * 2) / 1000));
        const out = await translate(key, input, session.language, lang);
        have[k] = out;
        fresh.push({ k, input, out, hash });
      }),
    );
  }

  // A translation that changed the story gets one second opinion from another model.
  const sentences = fresh.filter((f) => !f.k.startsWith("name:") && f.input.length >= 12);
  const doubtful = await unfaithful(key, sentences.map((f) => [f.k, f.input, f.out]));
  const second: [string, string, string][] = [];
  for (const f of fresh.filter((x) => doubtful.has(x.k))) {
    try {
      await reserveCredits(key.own, Math.max(0.01, (f.input.length * 2) / 1000));
      second.push([f.k, f.input, await translate(key, f.input, session.language, lang, "mayura:v1")]);
    } catch (e) {
      if (e instanceof QuotaExhausted) throw e;
    }
  }
  const stillDoubtful = await unfaithful(key, second);
  for (const [k, , out] of second) {
    if (stillDoubtful.has(k)) continue;
    have[k] = out;
    doubtful.delete(k);
    const f = fresh.find((x) => x.k === k)!;
    f.out = out;
  }
  // Only lines that passed are shared with other visitors.
  for (const f of fresh) {
    if (doubtful.has(f.k)) console.warn(`[rangmanch] translation of ${f.k} to ${lang} may be wrong`);
    else await cachePut(f.hash, "translate", f.out);
  }

  session.i18n = { ...session.i18n, [lang]: have };
  if (missing.length) await patchSession(id, { [field]: session.i18n });
  return { ...source, ...have };
}

export function toStory(id: string, session: Session, lang: Lang, t: Record<string, string>): Story {
  const spine = session.spine!;
  const seed = [...id].reduce((n, c) => n + c.charCodeAt(0), 0);
  return StorySchema.parse({
    id,
    mode: session.mode,
    language: lang,
    title: clip(t.title, 80),
    brief: clip(t.brief, 240),
    palette: PALETTES[seed % PALETTES.length],
    entities: spine.entities.map((e) => ({ id: e.id, name: clip(e.nameEn, 60), nameLocal: clip(t[`name:${e.id}`] ?? e.nameLocal, 60), assetId: e.id, hero: e.hero })),
    question: {
      asker: spine.question.speakerId,
      lineId: "q",
      text: clip(t.q, 200),
      reaskId: "re",
      reask: clip(t.re, 200),
      safeLabel: clip(t.safeLabel, 60),
      unsafeLabel: clip(t.unsafeLabel, 60),
    },
  });
}

export function bodiesOf(spine: SpineData, trueToLife = false): Record<string, Body> {
  return Object.fromEntries(
    spine.entities.map((e) => {
      if (e.kind === "human") {
        const rig = rigFor(e);
        return [e.id, { w: rig.w, h: rig.h, stageH: e.age === "child" ? 160 : 205 }];
      }
      // Creative stories size known animals and things relative to one another.
      const real = trueToLife ? speciesHeight(e) : null;
      return [e.id, { w: 100, h: 100, stageH: real ?? STAGE_HEIGHT[e.size], ...(real ? { real: true } : {}) }];
    }),
  );
}

const SLOT_OF: Record<string, Slot> = { s1: "scene-1", s2: "scene-2", s3: "scene-3", safe1: "ending-1", safe2: "ending-2", unsafe1: "ending-1", unsafe2: "ending-2" };

export function toScene(session: Session, sceneId: string, t: Record<string, string>): Scene {
  const spine = session.spine!;
  if (sceneId === "q") return questionScene(session, t);
  const s = semanticScenes(session)[sceneId];
  const ids = new Set(spine.entities.map((e) => e.id));
  // Whoever speaks is on stage.
  const actors = [...s.actors];
  for (const l of s.lines) if (ids.has(l.speakerId) && !actors.some((a) => a.id === l.speakerId)) actors.push({ id: l.speakerId, action: "idle", mood: "neutral" });
  const rules = session.extraction?.rules ?? [];
  const rule = rules.length && s.sourcePath !== "" ? (rules.find((r) => r.id === s.sourcePath) ?? rules[0]) : undefined;
  const noConsequence = Boolean(rule && sceneId.startsWith("unsafe") && !session.consequences?.[rule.id]);
  return SceneSchema.parse({
    id: sceneId,
    slot: SLOT_OF[sceneId],
    backdrop: s.backdrop,
    place: compilePlacements(actors, s.relations, bodiesOf(spine, session.mode === "open"), s.focus),
    setting: settingFor(session, s),
    focus: ids.has(s.focus) && actors.some((a) => a.id === s.focus) ? s.focus : undefined,
    lines: s.lines.map((l, i) => {
      const lineId = `${sceneId}${LINE_LETTERS[i]}`;
      return { id: lineId, who: l.speakerId, text: clip(t[lineId] ?? l.text, 240), emotion: actors.find((a) => a.id === l.speakerId)?.mood ?? "neutral", sourcePath: l.rule };
    }),
    sourcePath: rule?.id,
    noConsequence,
    mood: s.mood,
  });
}

/** Safety drills never get one. A scene that omits it stays where the story began, if its preset agrees. */
function settingFor(session: Session, s: Semantic): Scene["setting"] {
  if (session.mode !== "open" || !paintingOn()) return undefined;
  const first = session.spine!.scene1;
  const text = (s.setting?.trim() || (s.backdrop === first.backdrop ? first.setting?.trim() : "") || "").slice(0, 200);
  return text ? { key: placeKey(text), text } : undefined;
}

function questionScene(session: Session, t: Record<string, string>): Scene {
  const spine = session.spine!;
  const asker = spine.question.speakerId;
  const last = session.middle?.[1] ?? spine.scene1;
  const others = last.actors.filter((a) => a.id !== asker).slice(0, 2);
  return SceneSchema.parse({
    id: "q",
    slot: "question",
    backdrop: last.backdrop,
    setting: settingFor(session, last),
    focus: asker,
    place: compilePlacements([{ id: asker, action: "idle", mood: "neutral" }, ...others.map((a) => ({ ...a, action: "idle" as const, mood: "worried" as const }))], [], bodiesOf(spine, session.mode === "open"), asker),
    lines: [{ id: "q", who: asker, text: clip(t.q, 200), emotion: "neutral" }],
    sourcePath: session.extraction?.rules.length ? (session.extraction.rules.find((r) => r.id === spine.question.sourcePath) ?? session.extraction.rules[0]).id : undefined,
  });
}

export const verdictIds = (v: Verdict) => [`${v}1`, `${v}2`];

/* ---------- later chapters ---------- */

/** Writes the chapter that follows a choice. `history` is the story as it has been played so far. */
export function writeChapter(key: Key, id: string, session: Session, code: string, history: string): Promise<Act> {
  const field = `act:${code}`;
  const held = (session as unknown as Record<string, Act | undefined>)[field];
  if (held) return Promise.resolve(held);
  return once(`${field}:${id}`, async () => {
    const spine = session.spine!;
    const lang = session.language;
    const plan = LENGTH_PLAN[session.length ?? "short"];
    const number = code.length + 1;
    const known = new Set(spine.entities.map((e) => e.id));
    const room = Math.max(0, Math.min(plan.newPerChapter, MAX_CAST - spine.entities.length));
    const last = number === plan.chapters;
    const act = await generate(
      key,
      "chapter",
      Chapter,
      `${base(lang)}${staging(session)}

TASK: write chapter ${number} of ${plan.chapters} of a branching story. The listener has just made a choice. This chapter must follow from that choice: it changes what happens, the conflict and how characters react. Never repeat an earlier line.
- scenes: exactly 3. Scene 1 shows the direct result of the choice. Scene 3 leads into the new question but does not ask or answer it.
- entities: ONLY newcomers, at most ${room} (an ally, an obstacle or a signature item that appears in these scenes), with new ids. Same fields as the existing cast: kind "human", "creature" or "object"; hero false; nameEn a common English noun; nameLocal in the story's script; confusablesEn 4 different things.
- question: a character (speakerId) asks the listener what to do after scene 3. It names the actual new dilemma. safeLabel and unsafeLabel are two short button answers (under 40 characters), in equal tone, that lead to clearly different directions; safeLabel is what a careful, kind adult would advise. ruleEn states what makes an answer safe.
- endingsEn: what would follow a safe and an unsafe answer. ${last ? "This is the final choice: these must bring the whole story to a satisfying finish." : "The story continues after this."} Gentle: nobody is badly hurt.`,
      history,
      (v) => {
        v.scenes = v.scenes.slice(0, 3);
        const fresh: PlannedEntity[] = [];
        for (const e of v.entities) {
          e.id = e.id.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24);
          e.hero = false;
          if (e.id && e.id !== "narrator" && !known.has(e.id) && !fresh.some((f) => f.id === e.id) && fresh.length < room) fresh.push(e);
        }
        v.entities = fresh;
        const ids = new Set([...known, ...fresh.map((e) => e.id)]);
        v.scenes.forEach((s) => onlyCast(s, ids));
        if (v.scenes.length !== 3) return "exactly 3 scenes";
        if (!ids.has(v.question.speakerId)) v.question.speakerId = spine.entities.find((e) => e.hero)?.id ?? spine.entities[0].id;
        const q = v.question;
        return wrongLanguage(lang, [q.text, q.reask, q.safeLabel, q.unsafeLabel]) ?? v.scenes.map((s) => checkScene(s, ids, lang)).find(Boolean) ?? null;
      },
      3600,
    );
    act.entities = act.entities.map((e) => {
      // Confusables are only used by the hero check, which newcomers skip.
      const nameLocal = lang === "en" ? e.nameEn.charAt(0).toUpperCase() + e.nameEn.slice(1) : e.nameLocal;
      return { ...e, nameLocal, kind: PERSON.test(e.nameEn.trim()) ? ("human" as const) : e.kind };
    });
    await patchSession(id, { [field]: act });
    return act;
  });
}
