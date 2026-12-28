/**
 * The last recorded reel and its dubs, kept so a closed dialog loses nothing and
 * a second language needs no re-recording. Dropped as soon as another story is on stage.
 */
import { engine } from "../state/engine";
import type { Lang } from "../contracts";
import type { Dubbed, DubJob } from "./dub";
import type { Reel, ReelOptions } from "./reel";

export interface ReelSession {
  storyId: string;
  /** What the reel was recorded from. A different value means record again. */
  signature: string;
  reel: Reel;
  options: ReelOptions;
  language: Lang;
  title: string;
  jobs: Partial<Record<Lang, DubJob>>;
  dubs: Partial<Record<Lang, Dubbed>>;
}

let held: ReelSession | null = null;
let watching = false;

export const reelSession = {
  get: (storyId: string) => (held?.storyId === storyId ? held : null),
  set(next: ReelSession) {
    held = next;
    if (watching) return;
    watching = true;
    engine.subscribe(() => {
      const id = engine.get().story?.id;
      // Leaving a story frees its video. Coming back to the same one keeps it.
      if (held && id && id !== held.storyId) held = null;
    });
  },
};
