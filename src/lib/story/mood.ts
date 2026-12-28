/**
 * The emotional beat of a scene and the camera move that suits it. Both are
 * derived from the scene itself, so showcases and stories saved earlier get
 * them too; a mood chosen by the writer wins when there is one.
 */
import type { Mode, Scene, Slot, Verdict } from "../contracts";

export const MOODS = ["warm", "curious", "tense", "rainy", "market", "calm", "alert"] as const;
export type Mood = (typeof MOODS)[number];

export const CAMERAS = ["drift", "push", "pull", "shake", "hold"] as const;
export type CameraMove = (typeof CAMERAS)[number];

export const MOOD_LABEL: Record<Mood, string> = {
  warm: "warm and cheerful",
  curious: "curious",
  tense: "tense",
  rainy: "rainy",
  market: "bustling",
  calm: "calm",
  alert: "urgent safety alert",
};

const has = (scene: Scene, emotion: "worried" | "surprised" | "happy") => scene.lines.some((l) => l.emotion === emotion) || scene.place.some((p) => p.emotion === emotion);

export function moodOf(scene: Scene, mode: Mode, slot: Slot, verdict?: Verdict): Mood {
  const ending = slot.startsWith("ending");
  if (ending && verdict === "safe") return slot === "ending-2" ? "calm" : "warm";
  if (ending && verdict === "unsafe") return mode === "drill" ? (slot === "ending-1" ? "alert" : "tense") : slot === "ending-1" ? "tense" : "calm";
  if (slot === "question") return mode === "drill" ? "tense" : "curious";
  if (scene.mood && (MOODS as readonly string[]).includes(scene.mood)) return scene.mood as Mood;
  if (scene.backdrop === "rain") return "rainy";
  if (has(scene, "worried")) return "tense";
  if (has(scene, "surprised")) return "curious";
  if (scene.backdrop === "bazaar" || scene.backdrop === "fair") return "market";
  return "warm";
}

export function cameraFor(scene: Scene, mode: Mode, slot: Slot, mood: Mood): CameraMove {
  if (slot === "question") return "push";
  if (mood === "alert") return "shake";
  if (slot === "ending-2") return "pull";
  if (has(scene, "surprised")) return "shake";
  if (slot === "scene-1") return "drift";
  if (scene.focus && (has(scene, "worried") || mood === "curious" || slot === "scene-3")) return "push";
  if (scene.place.some((p) => p.travel || p.enter !== "none")) return "drift";
  return mode === "drill" ? "hold" : scene.focus ? "push" : "drift";
}
