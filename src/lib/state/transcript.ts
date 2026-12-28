/** What the transcript shows and when a story may be exported. Pure, so both are easy to check. */
import { SLOTS, type Slot, type Story, type Verdict } from "../contracts";
import { S } from "../strings";
import { isAsking, isLoading, type AppState } from "./machine";

export const heardKey = (sceneId: string, lineId: string) => `${sceneId}:${lineId}`;

export interface TranscriptRow {
  key: string;
  slot: Slot;
  lineId: string;
  /** Null for the narrator and for the chosen direction. */
  speaker: string | null;
  text: string;
  /** Which chapter the line belongs to. Always 0 in a short story. */
  chapter: number;
}

export interface TranscriptSection {
  /** Unique across chapters. */
  id: string;
  title: string;
  rows: TranscriptRow[];
}

/** Only what the audience has reached. Unplayed scenes and other endings never appear. */
export function buildTranscript(state: AppState): TranscriptSection[] {
  if (!state.story) return [];
  if (state.totalChapters < 2) return chapterSections(state, state.story, state.slotScene, state.chosen ?? state.path, 0);
  const count = Math.max(state.book.length, state.chapter + 1);
  return Array.from({ length: count }, (_, i) => {
    const held = state.book[i];
    const here = i === state.chapter;
    if (!here && !held) return [];
    const choice = here ? (state.chosen ?? state.path ?? held?.verdict ?? null) : held.verdict;
    return chapterSections(state, here ? state.story! : held.story, here ? state.slotScene : held.slotScene, choice, i).map((s) => ({
      ...s,
      id: `${i}:${s.id}`,
      title: `${S.chapter.n(i + 1)} · ${s.title}`,
    }));
  }).flat();
}

function chapterSections(state: AppState, story: Story, slotScene: AppState["slotScene"], choice: Verdict | null, chapter: number): TranscriptSection[] {
  const { scenes, heard } = state;
  const name = (who: string) => (who === "narrator" ? null : (story.entities.find((m) => m.id === who)?.nameLocal ?? null));
  const sceneOf = (slot: Slot) => scenes[slotScene[slot] ?? ""];
  const rowsOf = (slot: Slot): TranscriptRow[] => {
    const scene = sceneOf(slot);
    if (!scene) return [];
    return scene.lines
      .filter((l) => heard[heardKey(scene.id, l.id)])
      .map((l) => ({ key: heardKey(scene.id, l.id), slot, lineId: l.id, speaker: name(l.who), text: l.text, chapter }));
  };

  const q = story.question;
  const qScene = sceneOf("question");
  const asked: TranscriptRow[] = [];
  if (qScene?.lines[0] && heard[heardKey(qScene.id, qScene.lines[0].id)]) {
    // The same words as the bubble over the stage.
    asked.push({ key: heardKey(qScene.id, q.lineId), slot: "question", lineId: qScene.lines[0].id, speaker: name(q.asker), text: q.text, chapter });
    if (heard[heardKey(qScene.id, q.reaskId)]) asked.push({ key: heardKey(qScene.id, q.reaskId), slot: "question", lineId: q.reaskId, speaker: name(q.asker), text: q.reask, chapter });
  }
  // A spoken, typed or drawn twist is quoted in the listener's own words.
  const road = state.book.slice(0, chapter).map((c) => c.step ?? c.verdict?.[0] ?? "").join("");
  const own = state.decisions.find((d) => d.code === road && d.kind !== "choice");
  const picked: TranscriptRow[] =
    asked.length && own
      ? [{ key: `choice:${chapter}:${own.step}`, slot: "ending-1", lineId: "choice", speaker: null, text: own.label, chapter }]
      : asked.length && choice
        ? [{ key: `choice:${chapter}:${choice}`, slot: "ending-1", lineId: "choice", speaker: null, text: choice === "safe" ? q.safeLabel : q.unsafeLabel, chapter }]
        : [];

  const sections: TranscriptSection[] = [
    { id: "scene-1", title: S.slots["scene-1"], rows: rowsOf("scene-1") },
    { id: "scene-2", title: S.slots["scene-2"], rows: rowsOf("scene-2") },
    { id: "scene-3", title: S.slots["scene-3"], rows: rowsOf("scene-3") },
    { id: "question", title: S.slots.question, rows: asked },
    { id: "choice", title: S.transcript.choice, rows: picked },
    { id: "ending", title: S.transcript.ending, rows: [...rowsOf("ending-1"), ...rowsOf("ending-2")] },
  ];
  return sections.filter((s) => s.rows.length > 0);
}

/** The row to light up: where the player is now. */
export function activeRowKey(state: AppState): string | null {
  const scene = state.scenes[state.slotScene[state.slot] ?? ""];
  if (!scene || !state.story || isLoading(state.phase) || state.phase === "home") return null;
  if (isAsking(state.phase)) {
    const q = state.story.question;
    const asked = state.scenes[state.slotScene.question ?? ""];
    return asked ? heardKey(asked.id, state.ask === 1 ? q.reaskId : q.lineId) : null;
  }
  return state.activeLine ? heardKey(scene.id, state.activeLine) : null;
}

/** Why the story cannot be exported yet, or null when it can. */
export function exportBlock(state: AppState): string | null {
  const { story, language, phase, answer, scenes, slotScene, slots, assetOrder, assetStatus, translating, error } = state;
  const why = S.export.why;
  if (error) return why.stopped;
  if (!story || !language || isLoading(phase) || phase === "home") return why.unfinished;
  if (translating) return why.translating;
  const left = state.totalChapters - 1 - state.chapter;
  if (left > 0) return why.choices(left + 1);
  if (phase === "judging") return why.ending;
  if (isAsking(phase) || !answer || answer.verdict === "unclear") return why.unfinished;
  if (SLOTS.some((slot) => !scenes[slotScene[slot] ?? ""])) return why.ending;
  if (SLOTS.some((slot) => slots[slot] === "drawing")) return why.ending;
  if (slots["ending-1"] === "waiting" || slots["ending-2"] === "waiting") return why.ending;
  if (assetOrder.some((id) => assetStatus[id] !== "ready" && assetStatus[id] !== "simple")) return why.drawings;
  return null;
}
