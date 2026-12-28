"use client";
import { useSyncExternalStore } from "react";
import { z } from "zod";
import { ASPECT_IDS, LENGTHS } from "../format";
import { AssetSchema, checkAssetRefs, checkSceneRefs, checkStoryRefs, LangSchema, SceneSchema, StorySchema, VerdictSchema } from "../contracts";

/**
 * Finished stories, kept in IndexedDB on this device only.
 *
 * What goes in: the story, its scenes, its drawings and its generated voices.
 * What never goes in: mic recordings, answer transcripts, uploaded pages, and
 * anything from a safety drill.
 */
const KEEP = 10;
const DB = "rangmanch";
const FULL = "stories";
const META = "meta";

const RecordSchema = z.object({
  id: z.string().min(1).max(60),
  savedAt: z.number(),
  sample: z.boolean(),
  story: StorySchema,
  scenes: z.array(SceneSchema).min(4).max(4),
  endings: z.object({ safe: z.array(SceneSchema).length(2).optional(), unsafe: z.array(SceneSchema).length(2).optional() }),
  assets: z.array(AssetSchema).max(60),
  /* Project setup. Stories saved before it existed have none of these. */
  name: z.string().max(80).optional(),
  aspect: z.enum(ASPECT_IDS).optional(),
  length: z.enum(LENGTHS).optional(),
  /** Longer stories: the chapters before the last one, which is `story` and `scenes`. */
  /* The story map. Stories saved before it have none. */
  map: z
    .object({
      journey: z.object({
        forks: z.record(z.string(), z.object({ question: z.string(), safe: z.string(), unsafe: z.string(), lang: LangSchema })),
        taken: z.record(z.string(), z.object({ label: z.string(), kind: z.enum(["choice", "twist", "drawing"]) })),
        finished: z.array(z.string()),
      }),
      decisions: z.array(
        z.object({ code: z.string(), step: z.string(), kind: z.enum(["choice", "twist", "drawing"]), question: z.string(), label: z.string(), other: z.string(), rating: z.enum(["safe", "caution", "risky"]), lang: LangSchema, player: z.string().optional() }),
      ),
      chapters: z.array(z.object({ code: z.string().max(4), story: StorySchema, scenes: z.array(SceneSchema).length(4) })).max(40),
      endings: z.record(z.string(), z.array(SceneSchema).length(2)),
      /** The road of the saved ending. */
      last: z.string().max(4),
      sealed: z.record(z.string(), z.string()).optional(),
      coop: z.object({ players: z.tuple([z.object({ name: z.string().max(20), lang: LangSchema }), z.object({ name: z.string().max(20), lang: LangSchema })]) }).optional(),
    })
    .optional(),
  earlier: z.array(z.object({ code: z.string().max(4), story: StorySchema, scenes: z.array(SceneSchema).length(4), verdict: VerdictSchema })).max(3).optional(),
});
export type RecentRecord = z.infer<typeof RecordSchema> & { audio: Record<string, ArrayBuffer> };

const MetaSchema = z.object({ id: z.string(), title: z.string(), language: LangSchema, savedAt: z.number(), thumb: z.string().startsWith("data:image/").or(z.literal("")) });
export type RecentMeta = z.infer<typeof MetaSchema>;

interface Shelf {
  /** False hides everything about recent stories, without an error. */
  available: boolean;
  items: RecentMeta[];
}
const EMPTY: Shelf = { available: false, items: [] };
let shelf: Shelf = EMPTY;
const listeners = new Set<() => void>();
function publish(next: Shelf) {
  shelf = next;
  listeners.forEach((l) => l());
}

let opening: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(FULL, { keyPath: "id" });
      req.result.createObjectStore(META, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("blocked"));
  });
  return opening;
}
const ask = <T>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
const finished = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });

export async function refreshRecents(): Promise<void> {
  try {
    if (typeof indexedDB === "undefined") return publish(EMPTY);
    const db = await open();
    const rows = await ask(db.transaction(META).objectStore(META).getAll() as IDBRequest<unknown[]>);
    const items = rows
      .map((r) => MetaSchema.safeParse(r))
      .flatMap((r) => (r.success ? [r.data] : []))
      .sort((a, b) => b.savedAt - a.savedAt);
    publish({ available: true, items });
  } catch {
    publish(EMPTY);
  }
}

export async function saveRecent(record: RecentRecord, thumb: string): Promise<void> {
  try {
    const { audio, ...rest } = record;
    const clean = RecordSchema.parse(rest);
    const db = await open();
    const tx = db.transaction([FULL, META], "readwrite");
    const done = finished(tx);
    tx.objectStore(FULL).put({ ...clean, audio });
    const meta: RecentMeta = { id: clean.id, title: clean.name ?? clean.story.title, language: clean.story.language, savedAt: clean.savedAt, thumb };
    tx.objectStore(META).put(meta);
    // Only the newest ten stay.
    const all = await ask(tx.objectStore(META).getAll() as IDBRequest<RecentMeta[]>);
    for (const old of all.sort((a, b) => b.savedAt - a.savedAt).slice(KEEP)) {
      tx.objectStore(META).delete(old.id);
      tx.objectStore(FULL).delete(old.id);
    }
    await done;
    await refreshRecents();
  } catch (e) {
    // A full disk or a private window. The story on stage is not affected.
    console.info("[rangmanch] story not saved:", e instanceof Error ? e.message : e);
  }
}

/** Checked again on the way out, exactly like a response from the server. */
export async function loadRecent(id: string): Promise<RecentRecord | null> {
  try {
    const db = await open();
    const raw = (await ask(db.transaction(FULL).objectStore(FULL).get(id) as IDBRequest<unknown>)) as { audio?: unknown } | undefined;
    const parsed = RecordSchema.safeParse(raw);
    if (!parsed.success) return null;
    const { story, scenes, endings, assets } = parsed.data;
    const all = [...scenes, ...(endings.safe ?? []), ...(endings.unsafe ?? [])];
    const bad = [...checkStoryRefs(story), ...all.flatMap((s) => checkSceneRefs(story, s)), ...assets.flatMap(checkAssetRefs)];
    for (const c of parsed.data.earlier ?? []) bad.push(...checkStoryRefs(c.story), ...c.scenes.flatMap((s) => checkSceneRefs(c.story, s)));
    // A damaged branch is dropped with its map, never the story itself.
    const map = parsed.data.map;
    if (map && map.chapters.some((c) => checkStoryRefs(c.story).length || c.scenes.some((s) => checkSceneRefs(c.story, s).length))) delete parsed.data.map;
    if (bad.length) return null;
    const audio: Record<string, ArrayBuffer> = {};
    for (const [k, v] of Object.entries((raw?.audio ?? {}) as Record<string, unknown>)) if (v instanceof ArrayBuffer) audio[k] = v;
    return { ...parsed.data, audio };
  } catch {
    return null;
  }
}

async function remove(run: (tx: IDBTransaction) => void) {
  try {
    const db = await open();
    const tx = db.transaction([FULL, META], "readwrite");
    const done = finished(tx);
    run(tx);
    await done;
  } catch {
    // Nothing to undo: the list below shows what is really there.
  }
  await refreshRecents();
}
export const deleteRecent = (id: string) =>
  remove((tx) => {
    tx.objectStore(FULL).delete(id);
    tx.objectStore(META).delete(id);
  });
/** Renames a saved story or changes its canvas, without touching its place in the list. A null name goes back to the story's title. */
export async function updateRecent(id: string, change: { name?: string | null; aspect?: (typeof ASPECT_IDS)[number] }): Promise<void> {
  try {
    const db = await open();
    const tx = db.transaction([FULL, META], "readwrite");
    const done = finished(tx);
    const full = await ask(tx.objectStore(FULL).get(id) as IDBRequest<(Omit<RecentRecord, "name"> & { name?: string }) | undefined>);
    const meta = await ask(tx.objectStore(META).get(id) as IDBRequest<RecentMeta | undefined>);
    if (full && meta) {
      if (change.name !== undefined) {
        if (change.name) full.name = change.name;
        else delete full.name;
        meta.title = change.name ?? full.story.title;
      }
      if (change.aspect) full.aspect = change.aspect;
      tx.objectStore(FULL).put(full);
      tx.objectStore(META).put(meta);
    }
    await done;
  } catch (e) {
    console.info("[rangmanch] story not updated:", e instanceof Error ? e.message : e);
  }
  await refreshRecents();
}

/** Showcases are bundled, so a visitor's name for one is kept beside them. */
const NAMES = "rm-showcase-names";
export function showcaseName(slug: string): string | null {
  try {
    return (JSON.parse(localStorage.getItem(NAMES) ?? "{}") as Record<string, string>)[slug] ?? null;
  } catch {
    return null;
  }
}
export function saveShowcaseName(slug: string, name: string | null): void {
  try {
    const all = JSON.parse(localStorage.getItem(NAMES) ?? "{}") as Record<string, string>;
    if (name) all[slug] = name;
    else delete all[slug];
    localStorage.setItem(NAMES, JSON.stringify(all));
  } catch {
    // Blocked storage: the name lasts for this visit.
  }
}

export const clearRecents = () =>
  remove((tx) => {
    tx.objectStore(FULL).clear();
    tx.objectStore(META).clear();
  });

export function useRecents(): Shelf {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => shelf,
    () => EMPTY,
  );
}
