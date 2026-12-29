"use client";
/** Backstage: a voiced one-to-one with someone who lived through this run. */
import { Pause, RotateCcw, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { honest, post, sayBytes, VoiceOut } from "@/lib/companion/api";
import { isLead } from "@/lib/companion/banter";
import { castOf, endingOf, runContext } from "@/lib/companion/run";
import { useWhispers } from "@/lib/companion/whispers";
import type { Entity, Lang } from "@/lib/contracts";
import { isFixtureId } from "@/fixtures/stories";
import { engine, useApp } from "@/lib/state/engine";
import { speakCloned } from "@/lib/voices/api";
import { myVoices } from "@/lib/voices/store";
import { Button, cx } from "../common/Button";
import { Sheet } from "../common/Sheet";
import { AssetCanvas, SimpleShape } from "../stage/SmallCanvas";
import { MicInput } from "./MicInput";

interface Msg {
  from: "me" | "them";
  text: string;
  failed?: string;
}
/** Kept per run and character; a new run starts clean. */
const memory = new Map<string, { msgs: Msg[]; prompts: string[] }>();

type Starters = Record<"why" | "whisper" | "next" | "coach" | "example" | "quiz", string>;
const STARTERS: Partial<Record<Lang, Starters>> = {
  en: { why: "Why did you make that choice?", whisper: "What crossed your mind when I whispered to you?", next: "What happens to you next?", coach: "Coach me through the rule I missed", example: "Give me one real-life example of this rule", quiz: "Quiz me again casually" },
  hi: { why: "आपने वह फ़ैसला क्यों लिया?", whisper: "जब मैंने कान में कहा, तब आपके मन में क्या आया?", next: "अब आपके साथ आगे क्या होगा?", coach: "जो नियम मुझसे छूटा, उसे समझाइए", example: "इस नियम का एक असली उदाहरण दीजिए", quiz: "मुझसे आराम से दोबारा पूछिए" },
  bn: { why: "আপনি ওই সিদ্ধান্ত কেন নিলেন?", whisper: "আমি ফিসফিস করে বলার পর আপনার কী মনে হল?", next: "এরপর আপনার কী হবে?", coach: "যে নিয়মটা আমি ভুল করলাম সেটা বোঝান", example: "এই নিয়মের একটা বাস্তব উদাহরণ দিন", quiz: "আমাকে আবার সহজভাবে প্রশ্ন করুন" },
  ta: { why: "ஏன் அந்த முடிவை எடுத்தீர்கள்?", whisper: "நான் ரகசியமாகச் சொன்னபோது என்ன தோன்றியது?", next: "அடுத்து உங்களுக்கு என்ன நடக்கும்?", coach: "நான் தவறவிட்ட விதியை விளக்குங்கள்", example: "இந்த விதிக்கு ஒரு நிஜ உதாரணம் சொல்லுங்கள்", quiz: "மீண்டும் சாதாரணமாகக் கேளுங்கள்" },
};

function Face({ who, size }: { who: Entity; size: number }) {
  const { story, assetTick } = useApp();
  return (
    <span className="grid shrink-0 place-items-center overflow-hidden rounded-full bg-[#fff8ea]" style={{ width: size, height: size }}>
      {story && engine.assets[who.assetId] ? <AssetCanvas assetId={who.assetId} story={story} tick={assetTick} size={size - 6} /> : <SimpleShape size={size - 14} />}
    </span>
  );
}

export function GreenRoom({ initial, onClose }: { initial: string | null; onClose: () => void }) {
  const state = useApp();
  const secrets = useWhispers().secrets;
  const cast = castOf(state);
  const [picked, setPicked] = useState(initial);
  const who = cast.find((c) => c.id === picked) ?? cast.find((c) => c.hero) ?? cast[0];
  const [, setTick] = useState(0);
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const out = useRef<VoiceOut | null>(null);
  const job = useRef(0);
  const abort = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);
  // The run is part of the key, so an old plot can never surface in a new one.
  const slotKey = (id: string) => `${engine.run}:${id}`;
  const key = slotKey(who?.id ?? "");
  useEffect(() => {
    for (const k of memory.keys()) if (!k.startsWith(`${engine.run}:`)) memory.delete(k);
  }, []);
  const thread = memory.get(key) ?? { msgs: [], prompts: [] };
  const keep = (id: string, next: { msgs: Msg[]; prompts: string[] }) => {
    memory.set(slotKey(id), next);
    setTick((n) => n + 1);
  };

  const stop = () => {
    job.current++;
    abort.current?.abort();
    out.current?.stop();
    setSpeaking(false);
    setBusy(false);
  };
  useEffect(
    () => () => {
      abort.current?.abort();
      job.current++;
      out.current?.stop();
    },
    [],
  );
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [thread.msgs.length, busy]);

  const { story, language, mode, source, decisions, misses, scenes, slotScene, outcome } = state;
  if (!story || !who) return null;
  const lang = language ?? story.language;
  const drill = mode === "drill";
  const missedId = [...decisions].reverse().find((d) => d.ruleId && d.rating !== "safe")?.ruleId ?? (misses.length ? scenes[slotScene.question ?? ""]?.sourcePath : undefined);
  const missed = source?.rules.find((r) => r.id === missedId)?.text;
  const mine = secrets[who.id] ?? [];
  const words = STARTERS[lang] ?? STARTERS.en!;
  const starters = thread.prompts.length ? thread.prompts : drill ? [missed ? words.coach : words.example, missed ? words.example : words.why, words.quiz] : [words.why, ...(mine.length ? [words.whisper] : []), words.next];

  const voice = async (text: string) => {
    const mineJob = ++job.current;
    out.current ??= new VoiceOut();
    out.current.stop();
    setSpeaking(true);
    setNote("");
    try {
      const clone = myVoices.voiceFor(who.id);
      let data: ArrayBuffer | null = clone ? await speakCloned(clone, text.slice(0, 400), lang).catch(() => null) : null;
      data ??= await sayBytes({ language: lang, text: text.slice(0, 480), who: who.id, ...(isFixtureId(story.id) ? { showcase: story.id } : { storyId: story.id }), cast: story.entities.map((e) => e.id) });
      if (mineJob !== job.current) return;
      const ok = await out.current.play(data, () => setSpeaking(false));
      if (!ok) {
        setSpeaking(false);
        setNote("Tap Replay to hear the voice.");
      }
    } catch (e) {
      if (mineJob !== job.current) return;
      setSpeaking(false);
      setNote(`The voice didn't play. ${honest(e)} Tap Replay to retry.`);
    }
  };

  const ask = async (raw: string, resend = false) => {
    const message = raw.trim().slice(0, 400);
    if (!message || busy) return;
    stop();
    const target = who.id;
    const prior = (resend ? thread.msgs.slice(0, -1) : thread.msgs).filter((m) => !m.failed);
    const msgs: Msg[] = [...prior, { from: "me", text: message }];
    keep(target, { msgs, prompts: thread.prompts });
    setDraft("");
    setNote("");
    setBusy(true);
    const mineJob = job.current;
    abort.current = new AbortController();
    try {
      const res = await post(
        "backstage",
        {
          language: lang,
          mode,
          character: { name: who.nameLocal, role: who.hero ? "one of the leads" : "part of the cast" },
          context: runContext(engine.get()),
          // Only this character's own whispers ever leave for this conversation.
          secrets: mine,
          rules: drill ? (source?.rules.map((r) => r.text.slice(0, 600)) ?? []) : [],
          ...(missed ? { missed: missed.slice(0, 600) } : {}),
          history: prior.slice(-12).map((m) => ({ from: m.from, text: m.text.slice(0, 500) })),
          message,
        },
        z.object({ reply: z.string(), prompts: z.array(z.string()) }),
        abort.current.signal,
      );
      if (mineJob !== job.current) return;
      keep(target, { msgs: [...msgs, { from: "them", text: res.reply }], prompts: res.prompts });
      setBusy(false);
      void voice(res.reply);
    } catch (e) {
      if (mineJob !== job.current) return;
      setBusy(false);
      keep(target, { msgs: [...prior, { from: "me", text: message, failed: honest(e) }], prompts: thread.prompts });
    }
  };
  const lastRule = drill && story.question ? scenes[slotScene["scene-1"] ?? ""]?.lines.find((l) => !isLead(l.id)) : undefined;
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title="Green Room"
      description="Behind the curtain, one to one"
      width="md:w-[420px]"
      keepOpen
      footer={
        <div className="grid w-full gap-2">
          {note && (
            <p role="status" className="text-meta text-text-2">
              {note}
            </p>
          )}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void ask(draft);
            }}
          >
            <MicInput onStart={stop} onText={(t) => void ask(t)} onStatus={setNote} />
            <input dir="auto" value={draft} maxLength={400} onChange={(e) => setDraft(e.target.value)} aria-label={`Message ${who.nameLocal}`} placeholder="Type quietly…" className="h-11 min-w-0 flex-1 rounded-btn border border-line-strong bg-surface-2 px-3 text-body outline-none focus:border-focus" />
            <Button type="submit" look="primary" disabled={busy || !draft.trim()} aria-label="Send">
              <Send size={16} aria-hidden />
            </Button>
          </form>
        </div>
      }
    >
      <div className="grid gap-3" data-testid="green-room">
        <div role="tablist" aria-label="Cast backstage" className="flex gap-2 overflow-x-auto pb-1">
          {cast.map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={c.id === who.id}
              onClick={() => {
                stop();
                setNote("");
                setPicked(c.id);
              }}
              className={cx("press grid shrink-0 justify-items-center gap-1 rounded-card border-2 p-1.5", c.id === who.id ? "border-focus bg-surface-2" : "border-transparent")}
            >
              <Face who={c} size={44} />
              <span lang={story.language} className="max-w-16 truncate text-tiny font-bold">
                {c.nameLocal}
              </span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 rounded-card border border-line bg-surface-1 p-3">
          <span className={cx("rounded-full", speaking && "ring-4 ring-focus")}>
            <Face who={who} size={56} />
          </span>
          <div className="min-w-0 flex-1">
            <p lang={story.language} className="truncate text-body font-extrabold">
              {who.nameLocal}
            </p>
            <p className="text-meta text-text-2">
              {who.hero ? "Lead" : "Cast"} · {outcome ? endingOf(state) : "story paused"}
            </p>
            {speaking && (
              <p className="text-meta font-bold text-focus" role="status">
                Speaking…
              </p>
            )}
          </div>
          {speaking && (
            <button type="button" aria-label="Stop the voice" onClick={stop} className="press grid size-11 place-items-center rounded-btn border border-line-strong">
              <Pause size={16} aria-hidden />
            </button>
          )}
        </div>
        {!thread.msgs.length && <p className="text-body text-text-2">{drill && lastRule ? "Ask for coaching on the page's rules, or practise again." : "Ask them anything about what just happened."}</p>}
        <ol className="grid gap-2" aria-live="polite">
          {thread.msgs.map((m, i) => (
            <li key={i} className={cx("max-w-[88%] rounded-card px-3 py-2 text-body", m.from === "me" ? "justify-self-end bg-surface-2" : "justify-self-start border border-line-strong bg-surface-1")}>
              <p dir="auto">{m.text}</p>
              {m.from === "them" && (
                <button type="button" onClick={() => void voice(m.text)} className="press mt-1 flex min-h-9 items-center gap-1.5 text-meta font-bold text-text-2">
                  <RotateCcw size={14} aria-hidden /> Replay
                </button>
              )}
              {m.failed && (
                <p className="mt-1 text-meta text-danger">
                  {m.failed}{" "}
                  <button type="button" onClick={() => void ask(m.text, true)} className="min-h-9 font-bold underline">
                    Retry
                  </button>
                </p>
              )}
            </li>
          ))}
          {busy && <li className="text-meta text-text-2">{who.nameLocal} is thinking…</li>}
        </ol>
        <div ref={end} />
        <div className="flex flex-wrap gap-1.5">
          {starters.map((p) => (
            <button key={p} type="button" disabled={busy} onClick={() => void ask(p)} className="press min-h-11 rounded-full border border-line-strong px-3 text-left text-meta font-semibold disabled:opacity-40">
              {p}
            </button>
          ))}
        </div>
      </div>
    </Sheet>
  );
}
