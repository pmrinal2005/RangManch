"use client";
/** A private room: welcome, lobby, turns, weaving and playing together. */
import { ArrowDown, ArrowUp, Copy, Share2, UserMinus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { blobBase64 } from "@/lib/companion/api";
import { makeBeat, type BeatPayload } from "@/lib/companion/hostBeat";
import { liveChannel, roomCall, RoomProblem, roomProblem, saveSeat, savedSeat, type RoomView } from "@/lib/companion/room";
import type { Asset, Lang } from "@/lib/contracts";
import { useHasApiKey } from "@/lib/hooks/useHasApiKey";
import { MicInput } from "../companion/MicInput";
import { Button, cx } from "../common/Button";
import { AppLink } from "../shell/AppLink";
import { field } from "./CreateRoom";
import { RoomHeader } from "./RoomHeader";
import { RoomStage } from "./RoomStage";
import { STUDIO } from "@/lib/routes";

const REACTIONS = ["👏", "😂", "😮", "🔥"];

export function Room({ code }: { code: string }) {
  const [token, setToken] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [view, setView] = useState<RoomView | null>(null);
  const [dead, setDead] = useState("");
  const [trouble, setTrouble] = useState("");
  const [beat, setBeat] = useState<{ n: number; payload: BeatPayload; playAt: number } | null>(null);
  const live = useRef<Awaited<ReturnType<typeof liveChannel>>>(null);
  const realtime = useRef(false);
  const offset = useRef(0);
  const refreshRef = useRef<() => Promise<void>>(async () => {});
  const fetched = useRef(0);

  useEffect(() => {
    const id = setTimeout(() => {
      setToken(savedSeat(code));
      setChecked(true);
    }, 0);
    return () => clearTimeout(id);
  }, [code]);

  const refresh = useCallback(async () => {
    if (!token) return;
    try {
      const sent = Date.now();
      const next = await roomCall<RoomView>({ action: "state", code, token });
      offset.current = next.now - (sent + Date.now()) / 2;
      setView((old) => (old && old.version > next.version ? old : next));
      setTrouble("");
    } catch (e) {
      const p = e instanceof RoomProblem ? e.code : "network";
      if (p === "gone" || p === "forbidden") {
        saveSeat(code, null);
        setDead(roomProblem(e));
      } else setTrouble(roomProblem(e));
    }
  }, [code, token]);
  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  // Poll, and refresh at once when Supabase Realtime says something changed.
  useEffect(() => {
    if (!token || dead) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const loop = async () => {
      await refreshRef.current();
      if (!stopped) timer = setTimeout(loop, realtime.current ? 3500 : 1300);
    };
    void loop();
    void liveChannel(
      code,
      () => void refreshRef.current(),
      (on) => (realtime.current = on),
    ).then((c) => {
      if (stopped) c?.close();
      else live.current = c;
    });
    return () => {
      stopped = true;
      clearTimeout(timer);
      live.current?.close();
      live.current = null;
    };
  }, [code, token, dead]);

  const act = useCallback(
    async (body: Record<string, unknown>) => {
      try {
        await roomCall({ code, token, ...body });
        live.current?.ping();
        await refreshRef.current();
        return true;
      } catch (e) {
        setTrouble(roomProblem(e));
        return false;
      }
    },
    [code, token],
  );

  // Each new beat is fetched once by every device.
  const beatNo = view?.beat?.n ?? 0;
  const clip = view?.beat?.clip;
  const version = view?.version;
  useEffect(() => {
    if (!token || !clip || !view?.beat || fetched.current === beatNo) return;
    fetched.current = beatNo;
    const playAt = view.beat.playAt - offset.current;
    roomCall<{ data: BeatPayload }>({ action: "clip", code, token, id: clip })
      .then((r) => setBeat({ n: beatNo, payload: r.data, playAt }))
      .catch((e) => {
        fetched.current = 0; // the next poll tries again
        setTrouble(roomProblem(e));
      });
    // `version` retries a failed download on the next change.
  }, [beatNo, clip, code, token, version, view?.beat]);

  // Only the host's browser generates, with the host's own key.
  const weaving = useRef(false);
  const drawn = useRef(new Map<string, Asset>());
  const [progress, setProgress] = useState("");
  const job = view?.job ?? 0;
  const made = useRef(0);
  const [round, setRound] = useState(0);
  const language = view?.language;
  useEffect(() => {
    if (!job || !token || !language || weaving.current || made.current === job) return;
    weaving.current = true;
    made.current = job;
    makeBeat(code, token, language as Lang, drawn.current, setProgress)
      .catch(() => undefined)
      .finally(() => {
        weaving.current = false;
        setProgress("");
        // A turn that arrived while this one was being made is picked up next.
        setRound((n) => n + 1);
        live.current?.ping();
        void refreshRef.current();
      });
  }, [job, round, code, token, language]);

  if (dead)
    return (
      <Shell>
        <div className="card mt-6 grid gap-3 p-6 text-center">
          <p className="text-body font-bold">{dead}</p>
          <AppLink href={STUDIO} className="press mx-auto inline-flex min-h-11 items-center rounded-btn bg-primary px-4 font-bold text-primary-ink">
            Back to Home and solo play
          </AppLink>
        </div>
      </Shell>
    );
  if (!checked) return <Shell>{null}</Shell>;
  if (!token)
    return (
      <Shell>
        <Welcome
          code={code}
          onDead={setDead}
          onJoined={(t) => {
            saveSeat(code, t);
            setToken(t);
          }}
        />
      </Shell>
    );
  if (!view)
    return (
      <Shell>
        <p role="status" className="mt-6 text-center text-body text-text-2">
          {trouble || "Finding your seat…"}
        </p>
      </Shell>
    );
  return (
    <Shell wide>
      <Live view={view} act={act} beat={beat} trouble={trouble} progress={progress} code={code} onEnd={() => setDead("The room was ended and its data deleted.")} />
    </Shell>
  );
}

function Shell({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={cx("mx-auto w-full px-4 pb-12", wide ? "max-w-[980px]" : "max-w-[520px]")}>
      <RoomHeader />
      {children}
    </div>
  );
}

function Welcome({ code, onJoined, onDead }: { code: string; onJoined: (token: string) => void; onDead: (why: string) => void }) {
  const [info, setInfo] = useState<{ needsPasscode: boolean } | null>(null);
  const [name, setName] = useState("");
  const [passcode, setPasscode] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    roomCall<{ needsPasscode: boolean }>({ action: "peek", code })
      .then(setInfo)
      .catch((e) => (e instanceof RoomProblem && (e.code === "gone" || e.code === "bad") ? onDead(roomProblem(new RoomProblem("gone"))) : setProblem(roomProblem(e))));
  }, [code, onDead, attempt]);
  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setProblem("Add your name first.");
    setBusy(true);
    setProblem("");
    try {
      const r = await roomCall<{ token: string }>({ action: "join", code, name: name.trim(), ...(passcode ? { passcode } : {}) });
      onJoined(r.token);
    } catch (err) {
      setProblem(roomProblem(err));
      setBusy(false);
    }
  };
  return (
    <form onSubmit={join} className="card mt-6 grid gap-4 p-5">
      <h1 className="text-[24px] font-extrabold">You&apos;re invited to the stage</h1>
      <p className="text-body text-text-2">No account or API key needed. Just your name.</p>
      <label className="grid gap-1.5 text-body font-bold">
        Display name
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} dir="auto" className={field} />
      </label>
      {info?.needsPasscode && (
        <label className="grid gap-1.5 text-body font-bold">
          4-digit room passcode
          <input value={passcode} onChange={(e) => setPasscode(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" autoComplete="off" className={field} />
        </label>
      )}
      {problem && (
        <p role="alert" className="text-meta font-semibold text-danger">
          {problem}
        </p>
      )}
      <Button type="submit" look="primary" disabled={busy || !info}>
        {busy ? "Joining…" : "Join the room"}
      </Button>
      {!info && problem && <Button onClick={() => setAttempt((n) => n + 1)}>Retry</Button>}
    </form>
  );
}

function Live({ view, act, beat, trouble, progress, code, onEnd }: { view: RoomView; act: (b: Record<string, unknown>) => Promise<boolean>; beat: { payload: BeatPayload; playAt: number } | null; trouble: string; progress: string; code: string; onEnd: () => void }) {
  const hasKey = useHasApiKey();
  const [copied, setCopied] = useState("");
  const [confirmEnd, setConfirmEnd] = useState(false);
  const me = view.me;
  const current = view.players.find((p) => p.id === view.turn);
  const host = view.players.find((p) => p.host);
  const myTurn = view.turn === me.id;
  const speaker = view.players.find((p) => p.id === view.beat?.by);
  const link = () => `${location.origin}/room/${code}`;
  const canPick = me.host || (view.options.turnStyle === "pass" && myTurn);
  const status =
    view.phase === "lobby"
      ? me.host
        ? "Share the link, then start when everyone is here."
        : "Waiting for the host to start…"
      : view.phase === "turn"
        ? myTurn
          ? "You're holding the mic."
          : `Waiting for ${current?.name ?? "the next player"} to hold the mic…`
        : view.phase === "weaving"
          ? `Weaving ${current?.name ?? "a friend"}'s beat into the stage…`
          : view.phase === "playing"
            ? `Now playing ${speaker?.name ?? "a friend"}'s beat.`
            : canPick
              ? "Pass mic to…"
              : `Waiting for ${view.options.turnStyle === "pass" ? (current?.name ?? "the speaker") : "the host"} to pass the mic…`;

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" data-testid="room">
      <section className="min-w-0">
        <div className="relative">
          <RoomStage beat={beat?.payload ?? null} playAt={beat?.playAt ?? 0} title={beat?.payload.story.title ?? "Shared stage"} />
          <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-20 flex flex-wrap justify-center gap-2">
            {view.reactions.map((r) => (
              <span key={r.id} className="animate-bounce rounded-full bg-black/60 px-3 py-1 text-[22px] text-white motion-reduce:animate-none">
                {r.emoji} <span className="text-tiny">{r.by}</span>
              </span>
            ))}
          </div>
        </div>
      </section>
      <section className="grid min-w-0 content-start gap-3">
        <div className="card grid gap-2 p-4">
          <p role="status" aria-live="polite" className={cx("text-[18px] font-extrabold", ((view.phase === "turn" && !myTurn) || view.phase === "weaving") && "animate-pulse motion-reduce:animate-none")}>
            {status}
          </p>
          {!me.host && host?.away && <p className="rounded-btn bg-surface-2 px-3 py-2 text-meta font-bold text-warn">Waiting for host to reconnect…</p>}
          {view.notice && <p className="text-meta font-semibold text-warn">{view.notice}</p>}
          {progress && <p className="text-meta text-text-2">{progress}</p>}
          {trouble && (
            <p role="alert" className="text-meta font-semibold text-danger">
              {trouble}
            </p>
          )}
          {me.host && hasKey === false && <p className="text-meta text-text-2">Scenes are made with your Sarvam key. Add it from the menu unless this site already provides one.</p>}
          {view.phase === "turn" && myTurn && <Composer key={view.beat?.n ?? 0} view={view} act={act} />}
          {view.phase === "handoff" && canPick && (
            <div className="flex flex-wrap gap-2">
              {view.players.map((p) => (
                <Button key={p.id} disabled={p.away} onClick={() => void act({ action: "pass", to: p.id })}>
                  Pass mic to {p.name}
                </Button>
              ))}
            </div>
          )}
          {view.phase !== "lobby" && !(view.phase === "turn" && myTurn) && (
            <div className="flex gap-2" aria-label="Stage reactions">
              {REACTIONS.map((emoji) => (
                <button key={emoji} type="button" aria-label={`React ${emoji}`} onClick={() => void act({ action: "react", emoji })} className="press grid size-12 place-items-center rounded-full border border-line-strong text-[22px]">
                  {emoji}
                </button>
              ))}
            </div>
          )}
          {me.host && view.phase === "lobby" && (
            <Button look="primary" onClick={() => void act({ action: "start" })}>
              Start story
            </Button>
          )}
          {me.host && view.phase !== "lobby" && <Button onClick={() => void act({ action: "skip" })}>Skip / pass this turn</Button>}
        </div>

        <div className="card grid gap-2 p-4">
          <h2 className="text-body font-bold">In the room · turn order</h2>
          <ol className="grid gap-1.5">
            {view.players.map((p, i) => (
              <li key={p.id} aria-current={p.id === view.turn && view.phase !== "lobby" ? "true" : undefined} className={cx("flex min-h-11 items-center gap-2 rounded-btn border px-2.5", p.id === view.turn && view.phase !== "lobby" ? "border-focus bg-surface-2" : "border-line")}>
                <span aria-hidden className={cx("size-2.5 shrink-0 rounded-full", p.away ? "bg-warn" : "bg-ok")} />
                <span dir="auto" className="min-w-0 flex-1 truncate text-body font-semibold">
                  {i + 1}. {p.name}
                  {p.id === me.id && " (you)"}
                  <span className="text-meta text-text-2">
                    {p.host ? " · Host" : ""}
                    {p.away ? " · Away / reconnecting" : " · online"}
                  </span>
                </span>
                {me.host && (
                  <>
                    <button type="button" aria-label={`Move ${p.name} up`} disabled={i === 0} onClick={() => void act({ action: "reorder", player: p.id, dir: -1 })} className="press grid size-9 place-items-center disabled:opacity-30">
                      <ArrowUp size={15} aria-hidden />
                    </button>
                    <button type="button" aria-label={`Move ${p.name} down`} disabled={i === view.players.length - 1} onClick={() => void act({ action: "reorder", player: p.id, dir: 1 })} className="press grid size-9 place-items-center disabled:opacity-30">
                      <ArrowDown size={15} aria-hidden />
                    </button>
                    {!p.host && (
                      <button type="button" aria-label={`Remove ${p.name}`} onClick={() => void act({ action: "remove", player: p.id })} className="press grid size-9 place-items-center text-danger">
                        <UserMinus size={15} aria-hidden />
                      </button>
                    )}
                  </>
                )}
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2">
            <Button
              icon={<Copy size={16} aria-hidden />}
              onClick={() =>
                void navigator.clipboard
                  .writeText(link())
                  .then(() => setCopied("Link copied."))
                  .catch(() => setCopied(link()))
              }
            >
              Copy link
            </Button>
            <Button icon={<Share2 size={16} aria-hidden />} onClick={() => (navigator.share ? void navigator.share({ title: "Join my Rangmanch stage", url: link() }).catch(() => undefined) : setCopied(link()))}>
              Share
            </Button>
          </div>
          {copied && <p className="break-all text-meta text-text-2">{copied}</p>}
          {me.host &&
            (confirmEnd ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-meta font-bold">Delete this room for everyone?</span>
                <Button
                  look="primary"
                  onClick={() =>
                    void act({ action: "end" }).then(() => {
                      saveSeat(code, null);
                      onEnd();
                    })
                  }
                >
                  Yes, end it
                </Button>
                <Button onClick={() => setConfirmEnd(false)}>Keep</Button>
              </div>
            ) : (
              <Button look="quiet" onClick={() => setConfirmEnd(true)}>
                End &amp; delete room
              </Button>
            ))}
        </div>
        {view.recap.length > 0 && (
          <div className="card p-4">
            <h2 className="mb-1 text-body font-bold">Story so far</h2>
            <ol className="grid gap-1 text-meta text-text-2">
              {view.recap.map((r, i) => (
                <li key={i} dir="auto">
                  {r}
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>
    </div>
  );
}

/** Only ever shown to the player holding the mic. */
function Composer({ view, act }: { view: RoomView; act: (b: Record<string, unknown>) => Promise<boolean> }) {
  const [text, setText] = useState("");
  const [to, setTo] = useState("");
  const [cue, setCue] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (extra: Record<string, unknown>) => {
    setBusy(true);
    const ok = await act({ action: "submit", text: text.trim(), ...extra, ...(to && cue.trim() ? { whisper: { who: to, cue: cue.trim() } } : {}) });
    setBusy(false);
    setNote(ok ? "" : "Not sent. Please try again.");
  };
  return (
    <form
      className="grid gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) void submit({});
        else setNote("Type something, or tap the mic.");
      }}
    >
      <div className="flex gap-2">
        <textarea rows={2} dir="auto" value={text} maxLength={400} onChange={(e) => setText(e.target.value)} aria-label="Your beat" placeholder="What happens next? Any language." className="min-w-0 flex-1 resize-none rounded-btn border border-line-strong bg-surface-2 px-3 py-2 text-body outline-none focus:border-focus" />
        <MicInput send={(blob) => void blobBase64(blob).then((audio) => submit({ audio, mime: blob.type }))} onText={setText} onStatus={setNote} />
      </div>
      {view.options.whispers && view.cast.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-[140px_1fr]">
          <select value={to} onChange={(e) => setTo(e.target.value)} aria-label="Whisper to" className="h-11 rounded-btn border border-line-strong bg-surface-2 px-2 text-meta">
            <option value="">No whisper</option>
            {view.cast.map((c) => (
              <option key={c.id} value={c.id}>
                Whisper {c.name}
              </option>
            ))}
          </select>
          {to && <input dir="auto" value={cue} maxLength={160} onChange={(e) => setCue(e.target.value)} aria-label="Secret cue" placeholder="A secret cue for them…" className="h-11 min-w-0 rounded-btn border border-line-strong bg-surface-2 px-3 text-body" />}
        </div>
      )}
      {note && (
        <p role="status" className="text-meta text-text-2">
          {note}
        </p>
      )}
      <Button type="submit" look="primary" disabled={busy}>
        {busy ? "Sending…" : "Send to the stage"}
      </Button>
    </form>
  );
}
