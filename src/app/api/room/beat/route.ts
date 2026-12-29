/**
 * Turns one player's words into the next scene. Called only by the host's
 * browser (which holds the key); guests never reach this route successfully.
 */
import { z } from "zod";
import { LangSchema, type Lang } from "@/lib/contracts";
import { ask, assist, SAFE_STYLE } from "@/server/assist";
import { memberOf, mutate, readRoom, RoomError } from "@/server/rooms";
import { jsonBody } from "@/server/route";
import { createSession, getSession, newStoryId, patchSession } from "@/server/store";
import { base, checkScene, EntityPlan, onlyCast, Sem, toScene, toStory, type Session, type SpineData } from "@/server/story";

export const maxDuration = 60;

const Body = z.object({
  storyId: z.string().max(60).optional(),
  code: z.string().max(24),
  token: z.string().max(80),
  language: LangSchema,
  player: z.string().max(30),
  text: z.string().trim().min(1).max(400),
  recap: z.array(z.string().max(600)).max(12),
  whisper: z.object({ who: z.string().max(60), cue: z.string().max(160) }).nullish(),
});
const Out = z.object({ title: z.string().catch(""), newEntities: z.array(EntityPlan).catch([]), scene: Sem, summary: z.string().catch("") });

const emptyScene: SpineData["scene1"] = { backdrop: "stage", actors: [], relations: [], focus: "wide", lines: [], sourcePath: "" };

export function POST(req: Request) {
  return assist(req, async (r, key) => {
    const b = await jsonBody(r, Body);
    const lang = b.language as Lang;
    try {
      if (!memberOf((await readRoom(b.code)).data, b.token).host) throw new RoomError("forbidden");
    } catch {
      return Response.json({ field: "room" }, { status: 422 });
    }
    const existing = b.storyId ? await getSession<Session>(b.storyId) : null;
    const known = existing?.spine?.entities ?? [];
    const out = await ask(
      key,
      "room-beat",
      Out,
      `${base(lang)}

TASK: friends tell one story together, taking turns. Write the NEXT scene from ${b.player}'s contribution, following what already happened.
- newEntities: only characters or things not in the cast yet (at most 3; cast may hold 12 in total). Fields as in the schema; id is a short lowercase English word; nameLocal in the story language; confusablesEn 4 different things.
- scene: 1 to 3 lines. speakerId is a cast id or "narrator". Every actor id is in the cast.
- title: a short story title. summary: one English sentence saying what happened in this scene.
${b.whisper ? `- A private note for "${b.whisper.who}" only: shape that character's behaviour with it; no one else knows it, and title and summary never mention it.` : ""}
${SAFE_STYLE}`,
      `Cast so far: ${known.map((e) => `${e.id} (${e.nameEn})`).join(", ") || "none"}\nStory so far:\n${b.recap.join("\n") || "(this is the opening)"}\n${b.player} says: ${JSON.stringify(b.text)}${b.whisper ? `\nPrivate note for ${b.whisper.who}: ${JSON.stringify(b.whisper.cue)}` : ""}`,
      {
        maxTokens: 2200,
        temperature: 0.5,
        check: (v) => {
          const added = v.newEntities.filter((e) => /^[a-z0-9][a-z0-9-]{0,30}$/i.test(e.id) && e.id !== "narrator" && !known.some((k) => k.id === e.id));
          const ids = new Set([...known, ...added].slice(0, 12).map((e) => e.id));
          if (!ids.size) return "the cast needs at least one character in newEntities";
          onlyCast(v.scene, ids);
          return checkScene(v.scene, ids, lang);
        },
      },
    );
    const added = out.newEntities
      .filter((e, i, all) => /^[a-z0-9][a-z0-9-]{0,30}$/i.test(e.id) && e.id !== "narrator" && !known.some((k) => k.id === e.id) && all.findIndex((o) => o.id === e.id) === i)
      .slice(0, 3)
      .map((e, i) => ({ ...e, hero: known.length + i < 3 }));
    const entities = [...known, ...added].slice(0, 12);
    const title = existing?.title || out.title || "Our story";
    const spine: SpineData = {
      title,
      brief: out.summary || title,
      entities,
      beatsEn: [],
      question: { speakerId: entities[0].id, text: "…", reask: "…", safeLabel: "…", unsafeLabel: "…", questionEn: "…", ruleEn: "…", sourcePath: "" },
      endingsEn: { safe: "", unsafe: "" },
      scene1: out.scene ?? emptyScene,
    };
    const session: Session = { mode: "open", idea: b.text, language: lang, title, brief: out.summary || title, spine };
    const storyId = existing ? b.storyId! : newStoryId();
    if (existing) await patchSession(storyId, { spine, idea: b.text });
    else {
      await createSession(storyId, session);
      await mutate(b.code, (d) => void (d.storyId = storyId));
    }
    const story = toStory(storyId, session, lang, { title, brief: session.brief, q: "…", re: "…", safeLabel: "…", unsafeLabel: "…" });
    const scene = toScene(session, "s1", {});
    delete scene.setting;
    const n = Date.now().toString(36);
    scene.id = `beat-${n}`;
    scene.lines = scene.lines.map((l, i) => ({ ...l, id: `b${n}-${i}` }));
    return Response.json({ storyId, story, scene, summary: `${b.player}: ${out.summary || b.text}`.slice(0, 600) });
  });
}
