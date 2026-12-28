/**
 * Project setup choices: canvas shape, story length and name.
 * Shared by the browser and the server, so it has no browser-only imports.
 */

export const ASPECT_IDS = ["16:9", "9:16", "1:1", "4:3", "3:4", "4:5", "2.35:1"] as const;
export type AspectId = (typeof ASPECT_IDS)[number];
export const DEFAULT_ASPECT: AspectId = "9:16";
export const isAspect = (v: unknown): v is AspectId => ASPECT_IDS.includes(v as AspectId);

/**
 * The window onto the stage world, in stage units. Scenes are written around
 * x = 180 with the floor near y = 520; each frame is a different camera on them.
 * 9:16 is the original stage and renders exactly as it always has.
 */
export interface Frame {
  id: AspectId;
  w: number;
  h: number;
  /** World y at the top edge of the picture. */
  top: number;
}

export const FRAMES: Record<AspectId, Frame> = {
  "16:9": { id: "16:9", w: 764, h: 430, top: 167 },
  "9:16": { id: "9:16", w: 360, h: 640, top: 46 },
  "1:1": { id: "1:1", w: 500, h: 500, top: 110 },
  "4:3": { id: "4:3", w: 613, h: 460, top: 143 },
  "3:4": { id: "3:4", w: 420, h: 560, top: 61 },
  "4:5": { id: "4:5", w: 432, h: 540, top: 77 },
  "2.35:1": { id: "2.35:1", w: 940, h: 400, top: 192 },
};

export const ratioOf = (id: AspectId) => FRAMES[id].w / FRAMES[id].h;
/** Square and wider pictures are short, so the answer and ending cards sit under them. */
export const isWide = (id: AspectId) => ratioOf(id) >= 1;

export const ASPECTS: Record<AspectId, { name: string; cues: string; phrase: string }> = {
  "16:9": { name: "Widescreen", cues: "Desktop, YouTube, TV", phrase: "wide 16:9 landscape" },
  "9:16": { name: "Vertical", cues: "Phones, Shorts, Reels", phrase: "tall 9:16 portrait" },
  "1:1": { name: "Square", cues: "Instagram, feeds", phrase: "square 1:1" },
  "4:3": { name: "Classic", cues: "Tablets, slides", phrase: "4:3 landscape" },
  "3:4": { name: "Portrait", cues: "Classic portrait", phrase: "3:4 portrait" },
  "4:5": { name: "Social", cues: "Social portrait", phrase: "4:5 portrait" },
  "2.35:1": { name: "Cinematic", cues: "Cinema widescreen", phrase: "very wide 2.35:1 cinema" },
};

/** Pixel size of exported pictures and video. Even numbers, as video encoders require. */
export const EXPORT_SIZE: Record<AspectId, { w: number; h: number }> = {
  "16:9": { w: 1280, h: 720 },
  "9:16": { w: 720, h: 1280 },
  "1:1": { w: 1080, h: 1080 },
  "4:3": { w: 960, h: 720 },
  "3:4": { w: 720, h: 960 },
  "4:5": { w: 864, h: 1080 },
  "2.35:1": { w: 1280, h: 544 },
};

/* ---------- length ---------- */

export const LENGTHS = ["short", "medium", "long"] as const;
export type Length = (typeof LENGTHS)[number];
export const isLength = (v: unknown): v is Length => LENGTHS.includes(v as Length);

export const SCENES_PER_CHAPTER = 3;
export const ENDING_SCENES = 2;

/** A chapter is three scenes and one question. Short is a single chapter. */
export const LENGTH_PLAN: Record<Length, { name: string; chapters: number; minutes: string; cast: number; newPerChapter: number }> = {
  short: { name: "Short", chapters: 1, minutes: "about 1 min", cast: 8, newPerChapter: 0 },
  medium: { name: "Medium", chapters: 3, minutes: "about 3 min", cast: 10, newPerChapter: 2 },
  long: { name: "Long", chapters: 4, minutes: "about 4–5 min", cast: 12, newPerChapter: 2 },
};
export const MAX_CHAPTERS = 4;
export const MAX_CAST = 18;
export const scenesIn = (l: Length) => LENGTH_PLAN[l].chapters * SCENES_PER_CHAPTER + ENDING_SCENES;

/* ---------- names ---------- */

export const MAX_NAME = 80;
export const cleanName = (v: string) => v.replace(/\s+/g, " ").trim().slice(0, MAX_NAME);

/* ---------- remembered choice (browser) ---------- */

const KEY = "rm-aspect";
export function preferredAspect(): AspectId {
  try {
    const held = localStorage.getItem(KEY);
    if (isAspect(held)) return held;
  } catch {
    // Blocked storage: fall through to the device's shape.
  }
  return typeof matchMedia !== "undefined" && matchMedia("(min-width: 1024px) and (orientation: landscape)").matches ? "16:9" : "9:16";
}
export function rememberAspect(id: AspectId) {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // The choice still holds for this story.
  }
}
