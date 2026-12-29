/**
 * Runs only in the host's browser: turns a player's words (or voice) into a
 * finished scene with drawings and audio, then hands that to the room.
 */
import { z } from "zod";
import { call } from "../api";
import { StagePlayer } from "../audio/player";
import { AssetResponse, SceneSchema, StorySchema, TtsResponse, type Asset, type Lang, type Scene, type Story } from "../contracts";
import { buildTimeline } from "../state/timeline";
import { base64Bytes, honest, post, transcribe } from "./api";
import { roomCall } from "./room";

export interface BeatPayload {
  story: Story;
  scene: Scene;
  assets: Asset[];
  audio: Record<string, string>;
}
interface Taken {
  submission: { at: number; text: string; audio: string | null; mime: string | null; whisper: { who: string; cue: string } | null; name: string } | null;
  storyId?: string | null;
  recap?: string[];
}

const Beat = z.object({ storyId: z.string(), story: StorySchema, scene: SceneSchema, summary: z.string() });

export async function makeBeat(code: string, token: string, language: Lang, drawn: Map<string, Asset>, progress: (note: string) => void): Promise<void> {
  const taken = await roomCall<Taken>({ action: "take", code, token });
  const s = taken.submission;
  if (!s) return;
  try {
    let text = s.text.trim();
    if (s.audio) {
      progress(`Listening to ${s.name}…`);
      const heard = await transcribe(new Blob([base64Bytes(s.audio)], { type: s.mime ?? "audio/webm" }));
      text = [text, heard].filter(Boolean).join(" ").slice(0, 400);
    }
    if (!text) {
      await roomCall({ action: "fail", code, token, job: s.at, notice: `Nothing was heard from ${s.name}. Try again.` });
      return;
    }
    progress("Writing the scene…");
    const beat = await post(
      "room/beat",
      { ...(taken.storyId ? { storyId: taken.storyId } : {}), code, token, language, player: s.name, text, recap: taken.recap ?? [], whisper: s.whisper },
      Beat,
      undefined,
      55_000,
    );
    const signal = new AbortController().signal;
    progress("Drawing and voicing…");
    // A missing drawing or voice never stops the scene: it has captions and a stand-in.
    for (const e of beat.story.entities) {
      const id = `${beat.storyId}:${e.assetId}`;
      if (drawn.has(id) || !beat.scene.place.some((p) => p.ref === e.id)) continue;
      try {
        const { asset } = await call("asset", { storyId: beat.storyId, assetId: e.assetId }, AssetResponse, { signal, timeoutMs: 55_000 });
        drawn.set(id, asset);
      } catch {
        // stand-in
      }
    }
    const audio: Record<string, string> = {};
    const clips: Record<string, { durationMs: number; envelope: number[] }> = {};
    const player = new StagePlayer();
    await Promise.all(
      beat.scene.lines.map(async (l) => {
        try {
          const res = await call("tts", { storyId: beat.storyId, language, lineId: l.id, text: l.text.slice(0, 240), speaker: l.who }, TtsResponse, { signal, timeoutMs: 25_000 });
          if (!res.audioBase64) return;
          audio[l.id] = res.audioBase64;
          const clip = await player.decode(base64Bytes(res.audioBase64));
          if (clip) clips[l.id] = clip;
        } catch {
          // captions only
        }
      }),
    );
    const { durationMs } = buildTimeline(beat.scene, beat.story, clips, { font: "sans-serif", arrivals: {}, reduced: false });
    const assets = beat.story.entities.flatMap((e) => drawn.get(`${beat.storyId}:${e.assetId}`) ?? []);
    const payload: BeatPayload = { story: beat.story, scene: beat.scene, assets, audio };
    await roomCall({
      action: "publish",
      job: s.at,
      code,
      token,
      payload,
      durationMs: Math.min(90_000, Math.round(durationMs)),
      cast: beat.story.entities.map((e) => ({ id: e.id, name: e.nameLocal })),
      recap: beat.summary,
    });
  } catch (e) {
    const why = e instanceof Error && e.name === "RoomProblem" ? e.message : honest(e);
    await roomCall({ action: "fail", code, token, job: s.at, notice: `The host couldn't weave that beat. ${why}`.slice(0, 200) }).catch(() => undefined);
    throw e;
  }
}
