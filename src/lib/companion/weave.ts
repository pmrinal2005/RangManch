/** Puts whispered lines into the next beat. Nobody else's line is touched. */
import type { Emotion, Scene } from "../contracts";

export interface Change {
  who: string;
  text: string;
  emotion: Emotion;
  nod: string;
}

export const isWoven = (id: string) => /-w\d+$/.test(id);

export function weave(scene: Scene, changes: Change[], seq: number): Scene {
  const lines = [...scene.lines];
  const place = [...scene.place];
  changes.forEach((c, i) => {
    let at = -1;
    lines.forEach((l, n) => {
      if (l.who === c.who) at = n;
    });
    const line = { id: `${(at >= 0 ? lines[at].id : `${scene.id}-n${i}`).slice(0, 30)}-w${seq}`, who: c.who, text: c.text.slice(0, 240), emotion: c.emotion };
    if (at >= 0) lines[at] = line;
    else lines.push(line);
    const p = place.findIndex((q) => q.ref === c.who);
    if (p >= 0) place[p] = { ...place[p], emotion: c.emotion };
    else if (place.length < 12) place.push({ ref: c.who, x: i % 2 ? 80 : 280, y: 520, scale: 0.8, flip: i % 2 === 0, z: 9, rot: 0, emotion: c.emotion, enter: "none", travel: 0 });
  });
  return { ...scene, id: `${scene.id.slice(0, 30)}-w${seq}`, lines, place };
}
