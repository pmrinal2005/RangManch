/**
 * Asset routing: people use the hand-built rig, drill equipment uses reviewed
 * drawings, everything else is generated once, validated and cached.
 */
import { FIXTURE_ASSETS } from "@/fixtures/assets";
import { AssetSchema, type Asset } from "@/lib/contracts";
import { toAsset } from "@/lib/story/drawing";
import prompt from "./drawing-prompt.json";
import { allEntities } from "./acts";
import { rigFor } from "./people";
import { Invalid } from "./route";
import { chatJson, DRAW_MODEL, SarvamError, type Key } from "./sarvam";
import { cacheGet, cachePut, getSession, hashOf, patchSession, QuotaExhausted, reserveCredits } from "./store";
import type { PlannedEntity, Session } from "./story";

/** Byte-identical on every call; the asset description goes last, in the user turn. */
const SYSTEM = prompt.rules + prompt.examples;

/** Reviewed, hand-drawn equipment. Anything else safety-critical stays a labelled shape. */
const EQUIPMENT: [RegExp, string][] = [
  [/glove/i, "gloves"],
  [/goggle|eye protection/i, "goggles"],
  [/absorbent|spill kit/i, "kit"],
];
const SAFETY_GEAR = /helmet|hard ?hat|mask|respirator|harness|lanyard|extinguisher|fire ?blanket|glove|goggle|\bboots?\b|ear ?(plug|muff)|shield|\bvest\b|apron|first.?aid|eye ?wash|life ?jacket|gauntlet|(protective|safety) ?(glasses|eye ?wear)|eye ?wear|hearing|ear ?defender|haz ?mat|chemical suit|breathing apparatus|hi.?vis|safety/i;

const reviewedCopy = (libraryId: string, id: string): Asset => ({ ...FIXTURE_ASSETS[libraryId], id, reviewed: true });
const libraryMatch = (e: PlannedEntity) => Object.keys(FIXTURE_ASSETS).find((k) => new RegExp(`\\b${k}\\b`, "i").test(e.nameEn));

export async function makeAsset(key: Key, storyId: string, assetId: string, repair: boolean): Promise<Asset> {
  const session = await getSession<Session>(storyId);
  const e = session?.spine ? allEntities(session).find((x) => x.id === assetId) : undefined;
  if (!session || !e) throw new Invalid("assetId");

  if (e.kind === "human") return rigFor(e, session.mode === "drill");
  if (session.mode === "drill") {
    const found = EQUIPMENT.find(([re]) => re.test(e.nameEn));
    if (found) return reviewedCopy(found[1], assetId);
    if (SAFETY_GEAR.test(e.nameEn)) throw new Invalid("assetId:unreviewed-safety-equipment");
  }
  // Fallback plan if the drawing model fails the bake-off gate: set DRAW_MODE=library.
  if (process.env.DRAW_MODE === "library" && e.hero) {
    const id = libraryMatch(e);
    if (!id) throw new Invalid("assetId:not-in-library");
    return reviewedCopy(id, assetId);
  }

  const description = `Request: ${e.nameEn}. ${e.descriptionEn}. It must not be mistaken for: ${e.confusablesEn.slice(0, 4).join(", ")}. ${e.kind === "creature" ? "It is a living creature: give a face." : "It is an object: face is null."}`;
  const hash = hashOf(DRAW_MODEL, prompt.version, { schema: 1 }, description);
  if (!repair) {
    const hit = await cacheGet<unknown>(hash);
    if (hit) {
      await remember(storyId, assetId, hit);
      return AssetSchema.parse(toAsset(hit, assetId, e.nameEn));
    }
  }

  // One model call per request, and one repair per drawing per session.
  if (repair) {
    if ((session as unknown as Record<string, unknown>)[`repaired:${assetId}`]) throw new Invalid("repair:already-used");
    await patchSession(storyId, { [`repaired:${assetId}`]: true });
  }
  const previous = (session as unknown as Record<string, unknown>)[`drawing:${assetId}`];
  const mistaken = (session as unknown as Record<string, string | undefined>)[`clef:${assetId}`];
  const feedback = !repair
    ? ""
    : previous
      ? `\n\n${mistaken?.toLowerCase() === e.nameEn.trim().toLowerCase() ? "Your previous drawing was only just recognisable: make its most typical features bigger and clearer." : `Your previous drawing was mistaken for "${mistaken ?? "unrecognisable"}".`} Previous JSON: ${JSON.stringify(previous).slice(0, 6000)}\nRedraw it so it clearly reads as: ${e.nameEn}.`
      : "\n\nThe last attempt was rejected. Keep it simpler: at most 6 parts and 18 shapes.";

  await reserveCredits(key.own, 0.25);
  try {
    const raw = await chatJson(key, {
      model: DRAW_MODEL,
      name: "drawing",
      system: SYSTEM,
      user: description + feedback,
      schema: prompt.schema,
      maxTokens: 4096,
      temperature: 0.3,
    });
    const asset = AssetSchema.parse(toAsset(raw, assetId, e.nameEn));
    // Shared cache: server-generated JSON only, unapproved until a person reviews it.
    // A repair prompted by the browser's own PNG stays in this session: an
    // untrusted image must not be able to change what other visitors get.
    if (!(repair && mistaken)) await cachePut(hash, "drawing", raw);
    await remember(storyId, assetId, raw);
    return asset;
  } catch (err) {
    if (err instanceof SarvamError || err instanceof QuotaExhausted) throw err;
    console.warn(`[rangmanch] drawing ${assetId} rejected: ${(err instanceof Error ? err.message : String(err)).slice(0, 120)}`);
    // 422, not 503: the client should repair once or use a labelled shape.
    throw new Invalid("drawing");
  }
}

/** One key per asset, so parallel drawings cannot overwrite each other. */
const remember = (storyId: string, assetId: string, raw: unknown) => patchSession(storyId, { [`drawing:${assetId}`]: raw });
