"use client";
/** Chai-Table Addaa: two or three friends gossip about the story, and you can cut in. */
import { Hand, Pause, Play, SkipForward, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { honest, post, sayBytes, VoiceOut } from "@/lib/companion/api";
import { revealedWhispers, runContext } from "@/lib/companion/run";
import type { Lang } from "@/lib/contracts";
import { engine, useApp } from "@/lib/state/engine";
import { VOICES } from "@/server/voices";
import { Button, cx } from "../common/Button";
import { Sheet } from "../common/Sheet";
import { MicInput } from "./MicInput";

const VIBES = [
  { vibe: "The Plot Theorist", name: "Tara", face: "🔍", female: true },
  { vibe: "The Skeptic", name: "Bose", face: "🤨", female: false },
  { vibe: "The Drama Fan", name: "Meera", face: "🎭", female: true },
  { vibe: "The Peacemaker", name: "Kabir", face: "🕊️", female: false },
  { vibe: "The Comedian", name: "Pappu", face: "😄", female: false },
];
const FLAVORS: { lang: Lang; talk: string }[] = [
  { lang: "hi", talk: "Hinglish (Hindi in Devanagari mixed with English words)" },
  { lang: "bn", talk: "Bengali-English code-mix (Bengali script with English words)" },
  { lang: "ta", talk: "Tamil-English code-mix (Tamil script with English words)" },
];
const SPARKS = ["React to the ending", "Debate the hero's biggest mistake", "Pitch a wild sequel"];
/** After this many turns with nobody cutting in, the table waits. */
const AUTO_PAUSE = 5;

interface Friend {
  name: string;
  vibe: string;
  face: string;
  talk: string;
  lang: Lang;
  voice: string;
}
interface Line {
  name: string;
  text: string;
}
type Status = "thinking" | "speaking" | "paused" | "jumping" | "invite" | "error";

function seat(picks: number[], flavors: boolean, lang: Lang): Friend[] {
  const used = new Set<string>();
  return picks.map((p, i) => {
    const v = VIBES[p];
    const f = flavors ? FLAVORS[i % FLAVORS.length] : { lang, talk: "" };
    const set = VOICES[f.lang];
    const pool = [...(v.female ? [...set.female, ...set.male] : [...set.male, ...set.female]), set.narrator];
    const voice = pool.find((x) => !used.has(x)) ?? pool[0];
    used.add(voice);
    return { name: v.name, vibe: v.vibe, face: v.face, talk: f.talk, lang: f.lang, voice };
  });
}

export function Addaa({ onClose }: { onClose: () => void }) {
  const { story, language } = useApp();
  const lang = (language ?? story?.language ?? "en") as Lang;
  const [size, setSize] = useState(3);
  const [picks, setPicks] = useState([0, 1, 4]);
  const [flavors, setFlavors] = useState(false);
  const [topic, setTopic] = useState(SPARKS[0]);
  const [custom, setCustom] = useState("");
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [talking, setTalking] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [status, setStatus] = useState<Status>("thinking");
  const [floor, setFloor] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [muted, setMuted] = useState(false);
  const [draft, setDraft] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const out = useRef<VoiceOut | null>(null);
  /** Everything the running loop needs, so callbacks never act on stale state. */
  const table = useRef({ gen: 0, run: 0, friends: [] as Friend[], lines: [] as Line[], topic: SPARKS[0], loaded: false, abort: null as AbortController | null });

  const halt = useCallback(() => {
    const t = table.current;
    t.gen++;
    t.abort?.abort();
    t.loaded = false;
    out.current?.stop();
  }, []);
  // Leaving stops every sound and request.
  useEffect(() => halt, [halt]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [lines.length]);

  async function turn(userSaid?: string, forced?: string) {
    halt();
    const t = table.current;
    const gen = t.gen;
    const last = (name: string) => t.lines.map((l) => l.name).lastIndexOf(name);
    // Airtime is shared: whoever has been quiet longest goes next.
    const speaker = userSaid ? forced : (forced ?? [...t.friends].sort((a, b) => last(a.name) - last(b.name))[0].name);
    setStatus("thinking");
    setFloor(speaker ?? null);
    setNote("");
    t.abort = new AbortController();
    try {
      const state = engine.get();
      const res = await post(
        "addaa",
        {
          language: lang,
          context: `${runContext(state)}\n${revealedWhispers()}`.slice(0, 7000),
          topic: t.topic,
          friends: t.friends.map((f) => ({ name: f.name, vibe: f.vibe, talk: f.talk })),
          history: t.lines.slice(-12),
          ...(speaker ? { speaker } : {}),
          ...(userSaid ? { userSaid } : {}),
        },
        z.object({ speaker: z.string(), text: z.string() }),
        t.abort.signal,
      );
      if (gen !== t.gen) return;
      t.lines = [...t.lines, { name: res.speaker, text: res.text }];
      setLines(t.lines);
      await voice(res.speaker, res.text, gen);
    } catch (e) {
      if (gen !== t.gen) return;
      setStatus("error");
      setFloor(null);
      setNote(honest(e));
    }
  }

  async function voice(name: string, text: string, gen = table.current.gen) {
    const t = table.current;
    const f = t.friends.find((x) => x.name === name)!;
    setFloor(name);
    setStatus("thinking");
    try {
      const data = await sayBytes({ language: f.lang, text: text.slice(0, 480), voice: f.voice }, t.abort?.signal);
      if (gen !== t.gen) return;
      out.current ??= new VoiceOut();
      t.loaded = true;
      setStatus("speaking");
      const ok = await out.current.play(data, () => {
        if (gen !== t.gen) return;
        t.loaded = false;
        setFloor(null);
        t.run++;
        if (t.run >= AUTO_PAUSE) setStatus("invite");
        else void turn();
      });
      if (!ok && gen === t.gen) {
        setStatus("paused");
        setNote("Tap Resume to hear the table.");
      }
    } catch (e) {
      if (gen !== t.gen) return;
      setStatus("error");
      setNote(`The voice didn't play. ${honest(e)}`);
    }
  }

  const jumpIn = useCallback(() => {
    // The speaker stops at once: nobody talks over anybody.
    halt();
    setStatus("jumping");
    setFloor("You");
    setNote("");
    setTimeout(() => input.current?.focus(), 30);
  }, [halt]);

  useEffect(() => {
    if (!friends) return;
    const typing = (e: KeyboardEvent) => (e.target as HTMLElement).closest?.("input, textarea, select, [contenteditable]");
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" || typing(e)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.type === "keydown" && !e.repeat) jumpIn();
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKey, true);
    };
  }, [friends, jumpIn]);

  const submit = (raw: string) => {
    const said = raw.trim().slice(0, 300);
    if (!said) return setNote("Say or type something first.");
    const t = table.current;
    const low = said.toLowerCase();
    const named = t.friends.find((f) => low.includes(f.name.toLowerCase()) || low.includes(f.vibe.replace("The ", "").toLowerCase()));
    const pushback = /\b(no|nah|disagree|wrong|not really|nahi)\b|नहीं|না|இல்லை/i.test(said);
    const previous = [...t.lines].reverse().find((l) => l.name !== "You")?.name;
    const forced = named?.name ?? (pushback ? previous : undefined);
    t.lines = [...t.lines, { name: "You", text: said }];
    t.run = 0;
    setLines(t.lines);
    setDraft("");
    void turn(said, forced);
  };

  const start = () => {
    const cast = seat(picks.slice(0, size), flavors, lang);
    const spark = custom.trim() || topic;
    Object.assign(table.current, { friends: cast, lines: [], topic: spark, run: 0 });
    setLines([]);
    setTalking(spark);
    setFriends(cast);
    void turn();
  };

  const resume = () => {
    setNote("");
    if (table.current.loaded) {
      out.current?.resume();
      setStatus("speaking");
    } else {
      table.current.run = 0;
      void turn();
    }
  };

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} side="center" keepOpen title="Chai-Table Addaa" description={friends ? talking : "Pull up a stool and gossip about the story"} width="md:w-[min(680px,94vw)]">
      {!friends ? (
        <div className="grid gap-4" data-testid="addaa-setup">
          <fieldset>
            <legend className="mb-2 text-body font-bold">Friends at the table</legend>
            <div className="flex gap-2">
              {[2, 3].map((n) => (
                <Button key={n} aria-pressed={size === n} look={size === n ? "primary" : "secondary"} onClick={() => setSize(n)}>
                  {n} friends
                </Button>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-2 sm:grid-cols-3">
            {Array.from({ length: size }, (_, i) => (
              <label key={i} className="grid gap-1 rounded-card border border-line-strong p-2.5">
                <span className="text-[26px]" aria-hidden>
                  {VIBES[picks[i]].face}
                </span>
                <span className="text-body font-extrabold">{VIBES[picks[i]].name}</span>
                <select
                  aria-label={`Vibe of friend ${i + 1}`}
                  value={picks[i]}
                  onChange={(e) => {
                    const next = [...picks];
                    const v = Number(e.target.value);
                    // Two friends are never the same person: they swap.
                    const other = next.indexOf(v);
                    if (other >= 0) next[other] = next[i];
                    next[i] = v;
                    setPicks(next);
                  }}
                  className="h-11 rounded-btn border border-line-strong bg-surface-2 px-2 text-body"
                >
                  {VIBES.map((v, n) => (
                    <option key={v.vibe} value={n}>
                      {v.vibe}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <label className="flex min-h-11 items-center gap-2 text-body font-semibold">
            <input type="checkbox" checked={flavors} onChange={(e) => setFlavors(e.target.checked)} className="size-4 accent-[var(--focus)]" />
            Multi-Flavor Table (Hinglish, Bengali-English, Tamil-English)
          </label>
          <fieldset>
            <legend className="mb-2 text-body font-bold">Spark</legend>
            <div className="flex flex-wrap gap-2">
              {SPARKS.map((s) => (
                <Button
                  key={s}
                  aria-pressed={!custom && topic === s}
                  look={!custom && topic === s ? "primary" : "secondary"}
                  onClick={() => {
                    setTopic(s);
                    setCustom("");
                  }}
                >
                  {s}
                </Button>
              ))}
            </div>
            <input dir="auto" value={custom} maxLength={160} onChange={(e) => setCustom(e.target.value)} aria-label="Your own topic" placeholder="Or your own one-line topic…" className="mt-2 h-11 w-full rounded-btn border border-line-strong bg-surface-2 px-3 text-body outline-none focus:border-focus" />
          </fieldset>
          <Button look="primary" onClick={start}>
            ☕ Sit down
          </Button>
        </div>
      ) : (
        <div className="grid gap-3" data-testid="addaa-table">
          <ul className="flex flex-wrap items-stretch justify-center gap-2 rounded-stage border border-line bg-surface-2 p-3" aria-label="Seats">
            {[...friends, { name: "You", vibe: "Listener", face: "🙋" }].map((f) => {
              const live = floor === f.name;
              return (
                <li key={f.name} aria-current={live ? "true" : undefined} className={cx("grid w-[calc(50%-4px)] justify-items-center gap-1 rounded-card border-2 bg-surface-1 p-2 text-center sm:w-32", live ? "border-focus shadow-[0_0_24px_-4px_var(--focus)]" : "border-line")}>
                  <span className="text-[30px] leading-9" aria-hidden>
                    {f.face}
                  </span>
                  <span className="text-body font-extrabold">{f.name}</span>
                  <span className="text-tiny text-text-2">{f.vibe}</span>
                  <span aria-hidden className="flex h-3 items-end gap-0.5">
                    {live && status !== "thinking" && status !== "paused" && [0, 1, 2, 3].map((n) => <span key={n} className="w-1 animate-pulse rounded-full bg-focus motion-reduce:animate-none" style={{ height: 6 + (n % 2) * 6, animationDelay: `${n * 120}ms` }} />)}
                  </span>
                  {live && <span className="sr-only">has the floor</span>}
                </li>
              );
            })}
          </ul>
          <ol className="grid max-h-56 gap-1.5 overflow-y-auto rounded-card border border-line p-2.5" aria-live="polite">
            {lines.map((l, i) => (
              <li key={i} className={cx("text-body", i === lines.length - 1 ? "font-semibold" : "text-text-2")}>
                <b className={l.name === "You" ? "text-focus" : undefined}>{l.name}:</b> <span dir="auto">{l.text}</span>
              </li>
            ))}
            {status === "thinking" && <li className="text-meta text-text-2">{floor ?? "Someone"} is about to speak…</li>}
            <div ref={end} />
          </ol>
          {status === "invite" && <p className="rounded-btn bg-surface-2 px-3 py-2 text-center text-body font-bold">Jump in with your take or keep them talking?</p>}
          {status === "jumping" && <p className="text-center text-body font-bold text-focus" role="status">The table is quiet. Your turn.</p>}
          {note && (
            <p role="status" className="text-center text-meta text-text-2">
              {note}
            </p>
          )}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              submit(draft);
            }}
          >
            <MicInput onStart={jumpIn} onText={submit} onStatus={setNote} />
            <input ref={input} dir="auto" value={draft} maxLength={300} onFocus={() => status !== "jumping" && jumpIn()} onChange={(e) => setDraft(e.target.value)} aria-label="Your comment" placeholder="Drop your hot take…" className="h-11 min-w-0 flex-1 rounded-btn border border-line-strong bg-surface-2 px-3 text-body outline-none focus:border-focus" />
            <Button type="submit" disabled={!draft.trim()}>
              Send
            </Button>
          </form>
          <Button look="primary" icon={<Hand size={18} aria-hidden />} onClick={jumpIn} aria-keyshortcuts="Space">
            Jump in <span className="text-meta font-semibold opacity-70 max-sm:hidden">(Space)</span>
          </Button>
          <div className="flex flex-wrap justify-center gap-2">
            {status === "speaking" || status === "thinking" ? (
              <Button
                icon={<Pause size={16} aria-hidden />}
                onClick={() => {
                  if (table.current.loaded) out.current?.pause();
                  else halt();
                  setStatus("paused");
                }}
              >
                Pause
              </Button>
            ) : (
              <Button icon={<Play size={16} aria-hidden />} onClick={resume}>
                {status === "invite" ? "Keep them talking" : status === "error" ? "Retry" : "Resume"}
              </Button>
            )}
            <Button
              aria-pressed={muted}
              icon={muted ? <VolumeX size={16} aria-hidden /> : <Volume2 size={16} aria-hidden />}
              onClick={() => {
                out.current ??= new VoiceOut();
                out.current.setMuted(!muted);
                setMuted(!muted);
              }}
            >
              {muted ? "Unmute" : "Mute"}
            </Button>
            <Button
              icon={<SkipForward size={16} aria-hidden />}
              onClick={() => {
                table.current.run = 0;
                void turn();
              }}
            >
              Next voice
            </Button>
            <Button
              onClick={() => {
                halt();
                setFriends(null);
              }}
            >
              Change topic
            </Button>
            <Button look="quiet" onClick={onClose}>
              Back to story
            </Button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
