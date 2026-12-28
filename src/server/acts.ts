/**
 * Longer stories are a chain of chapters. A chapter is known by the choices that
 * led to it ("" for the first, then "s", "su", ...). A "view" presents any
 * chapter in the shape of a short story's session, so scenes, translation and
 * voices are built by exactly the same code.
 */
import type { Scene, Story, Verdict } from "@/lib/contracts";
import { Invalid } from "./route";
import { CODE_PATTERN, isTwistStep, verdictOfStep } from "@/lib/story/branch";
import type { Act, EndingsData, PlannedEntity, Session } from "./story";

type Bag = Record<string, unknown>;

export const codeOf = (trail: Verdict[]) => trail.map((v) => v[0]).join("");
export const prefixOf = (code: string) => (code ? `p${code}-` : "");

const actOf = (session: Session, code: string): Act => {
  const act = (session as unknown as Bag)[`act:${code}`] as Act | undefined;
  if (!act) throw new Invalid("chapter");
  return act;
};

/** Everyone who has appeared on any branch. For drawings and voices. */
export function allEntities(session: Session): PlannedEntity[] {
  const extra = Object.entries(session as unknown as Bag)
    .filter(([k]) => k.startsWith("act:"))
    .sort(([a], [b]) => a.length - b.length || a.localeCompare(b))
    .flatMap(([, act]) => (act as Act).entities);
  const all = [...session.spine!.entities, ...extra];
  return all.filter((e, i) => all.findIndex((o) => o.id === e.id) === i);
}

export function viewOf(session: Session, code: string): Session {
  if (!code) return session;
  if (!CODE_PATTERN.test(code)) throw new Invalid("chapter");
  const spine = session.spine!;
  const act = actOf(session, code);
  const cast = [...spine.entities, ...Array.from({ length: code.length }, (_, i) => actOf(session, code.slice(0, i + 1)).entities).flat()];
  const bag = session as unknown as Bag;
  return {
    ...session,
    spine: {
      ...spine,
      entities: cast.filter((e, i) => cast.findIndex((o) => o.id === e.id) === i),
      question: act.question,
      endingsEn: act.endingsEn,
      scene1: act.scenes[0],
    },
    middle: act.scenes.slice(1),
    endings: bag[`end:${code}`] as EndingsData | undefined,
    i18n: bag[`i18n:${code}`] as Session["i18n"],
  };
}

/** Ids are made unique per branch, so translations and voice clips never collide. */
export function inChapter(code: string, scene: Scene): Scene {
  const p = prefixOf(code);
  return p ? { ...scene, id: p + scene.id, lines: scene.lines.map((l) => ({ ...l, id: p + l.id })) } : scene;
}
export function storyInChapter(code: string, story: Story): Story {
  const p = prefixOf(code);
  return p ? { ...story, question: { ...story.question, lineId: `${p}q`, reaskId: `${p}re` } } : story;
}

/** The story as played along a road of steps, for the writer of what comes next. */
export function historyOf(session: Session, trail: Verdict[] | string): string {
  const spine = session.spine!;
  const road = typeof trail === "string" ? trail : codeOf(trail);
  const chapters = [...road].map((step, i) => {
    const verdict = verdictOfStep(step);
    const view = viewOf(session, road.slice(0, i));
    const scenes = [view.spine!.scene1, ...(view.middle ?? [])];
    const q = view.spine!.question;
    const said = scenes.flatMap((s) => s.lines.map((l) => `${l.speakerId}: ${l.text}`)).join("\n");
    const twist = (session as unknown as Bag)[`tw:${road.slice(0, i + 1)}`];
    const chosen = isTwistStep(step) && typeof twist === "string" ? `their own twist: "${twist}"` : verdict === "safe" ? q.safeLabel : q.unsafeLabel;
    const after = isTwistStep(step) ? "the story followed their twist" : view.spine!.endingsEn[verdict];
    return `CHAPTER ${i + 1}\n${said}\nQuestion: ${q.questionEn}\nThe listener chose (${verdict === "safe" ? "careful" : "daring"}): ${chosen}\nSo now: ${after}`;
  });
  const cast = viewOf(session, road.slice(0, -1)).spine!.entities.map((e) => ({ id: e.id, name: e.nameEn, kind: e.kind }));
  return [`The idea, in the speaker's own words:\n${session.idea}`, `Cast so far: ${JSON.stringify(cast)}`, `Title: ${spine.title}`, ...chapters].join("\n\n");
}
