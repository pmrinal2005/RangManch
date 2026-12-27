/** What the transcript shows and when a story may be exported. Pure, so both are easy to check. */
import { SLOTS, type Slot } from "../contracts";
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
}

export interface TranscriptSection {
  id: "scene-1" | "scene-2" | "scene-3" | "question" | "choice" | "ending";
  title: string;
  rows: TranscriptRow[];
}

/** Only what the audience has reached. Unplayed scenes and other endings never appear. */
export function buildTranscript(state: AppState): TranscriptSection[] {
  const { story, scenes, slotScene, heard } = state;
  if (!story) return [];
  const name = (who: string) => (who === "narrator" ? null : (story.entities.find((m) => m.id === who)?.nameLocal ?? null));
  const sceneOf = (slot: Slot) => scenes[slotScene[slot] ?? ""];
  const rowsOf = (slot: Slot): TranscriptRow[] => {
    const scene = sceneOf(slot);
    if (!scene) return [];
    return scene.lines
      .filter((l) => heard[heardKey(scene.id, l.id)])
      .map((l) => ({ key: heardKey(scene.id, l.id), slot, lineId: l.id, speaker: name(l.who), text: l.text }));
  };

  const q = story.question;
  const qScene = sceneOf("question");
  const asked: TranscriptRow[] = [];
  if (qScene?.lines[0] && heard[heardKey(qScene.id, qScene.lines[0].id)]) {
    // The same words as the bubble over the stage.
    asked.push({ key: heardKey(qScene.id, q.lineId), slot: "question", lineId: qScene.lines[0].id, speaker: name(q.asker), text: q.text });
    if (heard[heardKey(qScene.id, q.reaskId)]) asked.push({ key: heardKey(qScene.id, q.reaskId), slot: "question", lineId: q.reaskId, speaker: name(q.asker), text: q.reask });
  }
  const choice = state.chosen ?? state.path;
  const picked: TranscriptRow[] =
    asked.length && choice
      ? [{ key: `choice:${choice}`, slot: "ending-1", lineId: "choice", speaker: null, text: choice === "safe" ? q.safeLabel : q.unsafeLabel }]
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
  if (phase === "judging") return why.ending;
  if (isAsking(phase) || !answer || answer.verdict === "unclear") return why.unfinished;
  if (SLOTS.some((slot) => !scenes[slotScene[slot] ?? ""])) return why.ending;
  if (SLOTS.some((slot) => slots[slot] === "drawing")) return why.ending;
  if (slots["ending-1"] === "waiting" || slots["ending-2"] === "waiting") return why.ending;
  if (assetOrder.some((id) => assetStatus[id] !== "ready" && assetStatus[id] !== "simple")) return why.drawings;
  return null;
}
