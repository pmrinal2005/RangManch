import type { Asset, Lang, Palette, Scene, Story } from "@/lib/contracts";
import type { WideView } from "@/lib/render/poster";
import { prepareAsset, type AssetMap } from "@/lib/render/sketch";
import { FIXTURE_ASSETS } from "./assets";
import { audioUrl, buildStory, fixtureInfo, type FixtureId, type StoryBundle } from "./stories";

/**
 * The showcase manifest: everything the gallery, the hero and the stage need
 * to play a finished story without asking a server for anything.
 */
export interface Showcase {
  slug: string;
  id: FixtureId;
  /** In the story's own script. */
  title: string;
  titleEnglish: string;
  brief: string;
  language: Lang;
  type: "story" | "drill";
  seconds: number;
  /** `aside` is how far the hero slides the scene to the right, as a share of its width. */
  poster: { scene: string; tMs: number; view: WideView; aside: number };
  palette: Palette;
  story: Story;
  scenes: Record<string, Scene>;
  assets: Asset[];
  /** Line id to file, or null where no voice exists. */
  audio: Record<string, string | null>;
}

const SLUGS: [slug: string, id: FixtureId, view: WideView, aside: number][] = [
  ["peacock-mechanic", "peacock", { x: 176, y: 196, h: 366 }, 0.19],
  ["umbrella-elephant", "elephant", { x: 184, y: 176, h: 384 }, 0.19],
  ["kite-and-crow", "kite", { x: 178, y: 118, h: 436 }, 0.19],
  ["spill-in-bay-four", "spill", { x: 190, y: 214, h: 356 }, 0.26],
];

function entry(slug: string, id: FixtureId, view: WideView, aside: number): Showcase {
  const { native, mode, poster, seconds } = fixtureInfo(id);
  const { story, scenes } = buildStory(id);
  const lines = [...Object.values(scenes).flatMap((s) => s.lines.map((l) => l.id)), story.question.reaskId];
  return {
    slug,
    id,
    title: story.title,
    titleEnglish: buildStory(id, "en").story.title,
    brief: story.brief,
    language: native,
    type: mode === "drill" ? "drill" : "story",
    seconds,
    poster: { ...poster, view, aside },
    palette: story.palette,
    story,
    scenes,
    assets: [...new Set(story.entities.map((e) => e.assetId))].map((a) => FIXTURE_ASSETS[a]),
    audio: Object.fromEntries(lines.map((l) => [l, audioUrl(id, native, l)])),
  };
}

export const SHOWCASES: Showcase[] = SLUGS.map((s) => entry(...s));
export const findShowcase = (slug: string) => SHOWCASES.find((s) => s.slug === slug);

/** The same story in another language. Bundled, so this also needs no server. */
export const showcaseIn = (s: Showcase, lang: Lang): StoryBundle => buildStory(s.id, lang);

const prepared = new Map<string, AssetMap>();
/** Measured once per visit. Browser only: it needs an SVG path to measure with. */
export function showcaseAssets(s: Showcase): AssetMap {
  let map = prepared.get(s.slug);
  if (!map) {
    map = Object.fromEntries(s.assets.map((a) => [a.id, prepareAsset(a)]));
    prepared.set(s.slug, map);
  }
  return map;
}
