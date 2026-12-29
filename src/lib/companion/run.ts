/** What actually happened in this run, for the Green Room and the chai table. */
import type { Entity, Scene, Story } from "../contracts";
import type { AppState } from "../state/machine";
import { isLead } from "./banter";
import { whispers } from "./whispers";

export function castOf(state: AppState): Entity[] {
  if (!state.story) return [];
  const all = [...state.story.entities, ...state.book.flatMap((c) => c.story.entities)];
  return all.filter((m, i) => all.findIndex((o) => o.id === m.id) === i && all.findIndex((o) => o.nameLocal === m.nameLocal) === i);
}

/** Scenes the listener has actually seen, in order. Unplayed beats stay secret. */
export function seenScenes(state: AppState): { story: Story; scene: Scene }[] {
  const { story, scenes, slotScene, slots, book, chapter } = state;
  if (!story) return [];
  const before = book.slice(0, chapter).flatMap((c) =>
    Object.values(c.slotScene).flatMap((id) => (id && scenes[id] ? [{ story: c.story, scene: scenes[id] }] : [])),
  );
  const now = (Object.entries(slotScene) as [keyof typeof slots, string][]).flatMap(([slot, id]) =>
    (slots[slot] === "played" || slots[slot] === "playing" || state.phase === "done") && scenes[id] && !(state.phase === "done" && slots[slot] === "waiting") ? [{ story, scene: scenes[id] }] : [],
  );
  return [...before, ...now];
}

export function storyLines(state: AppState): string[] {
  return seenScenes(state).flatMap(({ story, scene }) =>
    scene.lines.filter((l) => !isLead(l.id)).map((l) => `${story.entities.find((m) => m.id === l.who)?.nameLocal ?? "Narrator"}: ${l.text}`),
  );
}

export function endingOf(state: AppState): string {
  if (!state.outcome) return "not reached yet";
  return state.outcome.verdict === "safe" ? "the good, safe ending" : "the mishap ending (a gentle lesson)";
}

/** Never includes anyone's whispers: the caller adds only what a listener may know. */
export function runContext(state: AppState): string {
  const { story, brief, decisions, misses } = state;
  if (!story) return "";
  return [
    `Story: ${story.title}. ${brief?.brief ?? story.brief}`,
    `Cast: ${castOf(state).map((c) => c.nameLocal).join(", ")}`,
    `What happened:\n${storyLines(state).slice(-24).join("\n")}`,
    state.phase === "home" ? "" : `Question asked: ${story.question.text}`,
    ...decisions.map((d) => `The listener chose: ${d.label}${d.said ? ` (said: ${d.said})` : ""} [${d.rating}]`),
    misses.length ? `Unclear or non-answers from the listener: ${misses.map((m) => m || "(nothing clear)").join("; ")}` : "",
    `Ending reached: ${endingOf(state)}`,
  ]
    .filter(Boolean)
    .join("\n")
    .slice(0, 6500);
}

export const revealedWhispers = () =>
  Object.entries(whispers.get().secrets)
    .map(([who, cues]) => `revealed whisper to ${whispers.get().cards[who]?.name ?? who}: ${cues.join("; ")}`)
    .join("\n");
