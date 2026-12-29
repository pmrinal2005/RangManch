/**
 * Story-matched backdrops: the drawing model paints each distinct location of
 * a creative story once, as data. Never used for Safety Drills, whose
 * surroundings stay the reviewed presets. BACKDROP_MODE=preset switches it off.
 */
import type { Painting } from "@/lib/contracts";
import { toPainting } from "@/lib/story/painting";
import { MAX_PAINTINGS, placeKey, samePlace } from "@/lib/story/setting";
import prompt from "./backdrop-prompt.json";
import { Invalid } from "./route";
import { chatJson, DRAW_MODEL, SarvamError, type Key } from "./sarvam";
import { cacheGet, cachePut, claim, getSession, hashOf, patchSession, QuotaExhausted, reserveCredits } from "./store";
import type { Semantic, Session } from "./story";

/** Credits counted against the daily cap for one new painting. */
export const PAINTING_CREDITS = 0.3;

/** What the painter is asked for: every setting on every branch written so far, by location key. */
export function settingsOf(session: Session): Map<string, string> {
  const bag = session as unknown as Record<string, unknown>;
  const scenes: (Semantic | undefined)[] = [session.spine?.scene1, ...(session.middle ?? []), ...(session.endings?.safe ?? []), ...(session.endings?.unsafe ?? [])];
  for (const [k, v] of Object.entries(bag)) {
    if (k.startsWith("act:")) scenes.push(...((v as { scenes?: Semantic[] }).scenes ?? []));
    if (k.startsWith("end:")) scenes.push(...((v as { safe?: Semantic[] }).safe ?? []), ...((v as { unsafe?: Semantic[] }).unsafe ?? []));
  }
  const out = new Map<string, string>();
  for (const s of scenes) {
    const text = s?.setting?.trim().slice(0, 200);
    if (text && !out.has(placeKey(text))) out.set(placeKey(text), text);
  }
  return out;
}

interface Held {
  text: string;
  raw?: unknown;
}

const inflight = new Map<string, Promise<Painting>>();

export function makePainting(key: Key, storyId: string, setKey: string): Promise<Painting> {
  const id = `${storyId}|${setKey}`;
  let job = inflight.get(id);
  if (!job) {
    job = paint(key, storyId, setKey).finally(() => inflight.delete(id));
    inflight.set(id, job);
  }
  return job;
}

async function paint(key: Key, storyId: string, setKey: string): Promise<Painting> {
  const session = await getSession<Session>(storyId);
  if (!session?.spine) throw new Invalid("storyId");
  if (session.mode !== "open") throw new Invalid("mode");
  const text = settingsOf(session).get(setKey);
  if (!text) throw new Invalid("setting");

  // One field per location, so parallel paintings cannot overwrite each other.
  const held = Object.entries(session as unknown as Record<string, unknown>)
    .filter(([k]) => k.startsWith("bg:"))
    .map(([k, v]) => ({ key: k.slice(3), ...(v as Held) }));
  const known = held.find((h) => h.raw && (h.key === setKey || samePlace(h.text, text)));
  if (known) return toPainting(known.raw, setKey);
  if (held.some((h) => h.key === setKey)) throw new Invalid("backdrop:already-tried");
  if (held.length >= MAX_PAINTINGS || !(await claim(`bg:${storyId}`, MAX_PAINTINGS))) throw new Invalid("backdrop:limit");
  await patchSession(storyId, { [`bg:${setKey}`]: { text } });

  const user = `Request: ${text}`;
  const hash = hashOf(DRAW_MODEL, prompt.version, {}, text.toLowerCase());
  const hit = await cacheGet<unknown>(hash);
  try {
    let raw = hit;
    if (!raw) {
      await reserveCredits(key.own, PAINTING_CREDITS);
      raw = await chatJson(key, { model: DRAW_MODEL, name: "backdrop", system: prompt.system, user, schema: prompt.schema, maxTokens: 4096, temperature: 0.4 });
    }
    const painting = toPainting(raw, setKey);
    if (!hit) await cachePut(hash, "backdrop", raw);
    await patchSession(storyId, { [`bg:${setKey}`]: { text, raw } });
    return painting;
  } catch (err) {
    if (err instanceof SarvamError || err instanceof QuotaExhausted) throw err;
    console.warn(`[rangmanch] backdrop "${text.slice(0, 60)}" rejected: ${(err instanceof Error ? err.message : String(err)).slice(0, 120)}`);
    throw new Invalid("backdrop");
  }
}
