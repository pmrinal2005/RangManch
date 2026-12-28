"use client";
import { BookOpen, Check, Download, Film, Languages, LoaderCircle, RotateCcw, Share2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { LANG_CODES, type Lang, type Verdict } from "@/lib/contracts";
import { DUB_PROBLEMS, dubReel, DubError, toVttText, type DubStep } from "@/lib/export/dub";
import { dubCredits, MAX_DUB_SECONDS } from "@/lib/export/dubLimits";
import { fileName } from "@/lib/export/model";
import { recordReel, reelDoc } from "@/lib/export/reel";
import { reelSession, type ReelSession } from "@/lib/export/reelSession";
import { loadFonts } from "@/lib/export/visual";
import { videoType } from "@/lib/export/video";
import { useKeyReady, usePauseStage } from "@/lib/hooks/useStudio";
import { engine, useApp } from "@/lib/state/engine";
import { exportBlock } from "@/lib/state/transcript";
import { titleOf } from "@/lib/state/machine";
import { LANGUAGE_NAMES } from "@/lib/strings";
import { myVoices } from "@/lib/voices/store";
import { Button, cx } from "../common/Button";
import { Dialog } from "../common/Dialog";
import { KeyPrompt } from "../voices/KeyPrompt";
import { ComicDialog } from "../wrap/ComicDialog";

type Phase = { at: "setup" } | { at: "working"; step: 1 | 2 | 3 | 4; note: string } | { at: "done" } | { at: "error"; message: string; target: Lang };

const BOX = "h-12 w-full rounded-btn border border-line-strong bg-surface-2 px-3 text-body outline-none focus:border-focus";

/** An object URL that is released when its blob changes or the dialog closes. */
function useBlobUrl(blob: Blob | undefined): string | undefined {
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : undefined), [blob]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  return url;
}

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function Option({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-body">
      <input type="checkbox" className="size-5 shrink-0" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

export function ReelDialog({ onClose }: { onClose: () => void }) {
  usePauseStage();
  const state = useApp();
  const { story, language, answer } = state;
  const ready = useKeyReady();
  const source = language ?? "en";
  const storyId = story?.id ?? "";
  const [session, setSession] = useState<ReelSession | null>(() => reelSession.get(storyId));
  const [phase, setPhase] = useState<Phase>(() => (session && Object.keys(session.dubs).length ? { at: "done" } : { at: "setup" }));
  const [target, setTarget] = useState<Lang>(source);
  const [shown, setShown] = useState<Lang>(() => (Object.keys(session?.dubs ?? {}).at(-1) as Lang | undefined) ?? source);
  const [captionChoice, setCaptions] = useState<boolean | null>(null);
  const [cards, setCards] = useState(() => session?.options.cards ?? true);
  const [verdict, setVerdict] = useState<Verdict>(answer?.verdict === "unsafe" ? "unsafe" : "safe");
  const [comic, setComic] = useState(false);
  const [notice, setNotice] = useState("");
  const run = useRef<AbortController | null>(null);
  /** Set at once on tap, before any re-render, so a double tap cannot start two jobs. */
  const busy = useRef(false);
  const supported = videoType() !== null;
  // A story not watched to the end can go either way, so the ending is chosen here.
  const pickEnding = exportBlock(state) !== null;
  // Once recorded, the captions stay as they are unless changed: a second language reuses the reel.
  const captions = captionChoice ?? session?.options.captions ?? target === source;
  const signature = JSON.stringify([source, pickEnding ? verdict : answer?.verdict, captions, cards, myVoices.get().narrator, myVoices.get().cast]);
  const reusable = session && session.signature === signature ? session : null;
  const working = phase.at === "working";

  useEffect(() => () => run.current?.abort(), []);
  useEffect(() => {
    if (!story) onClose();
  }, [story, onClose]);

  const dubbed = session?.dubs[shown];
  const video = dubbed?.video ?? session?.reel.blob;
  const videoUrl = useBlobUrl(video);
  const vtt = useMemo(() => (dubbed?.srt ? new Blob([toVttText(dubbed.srt)], { type: "text/vtt" }) : undefined), [dubbed]);
  const vttUrl = useBlobUrl(vtt);

  const keep = (next: ReelSession) => {
    reelSession.set(next);
    setSession(next);
  };

  /** Called straight from a tap, so the browser lets the recording have sound. */
  const go = async (lang: Lang) => {
    if (busy.current) return;
    busy.current = true;
    const control = (run.current = new AbortController());
    const signal = control.signal;
    let held = reusable;
    const audio = held ? null : new AudioContext();
    setNotice("");
    try {
      if (!held) {
        setPhase({ at: "working", step: 1, note: "Getting the voices ready" });
        const snap = await engine.reelSnapshot(verdict);
        signal.throwIfAborted();
        if (!snap) throw new Error("not ready");
        const options = { captions, cards };
        const doc = reelDoc(snap, options);
        await loadFonts(doc);
        const reel = await recordReel(doc, options, audio!, signal, (pct) => setPhase({ at: "working", step: 1, note: `${pct}% · keep this tab open` }));
        signal.throwIfAborted();
        held = { storyId, signature, reel, options, language: snap.language, title: titleOf(engine.get()) ?? snap.title, jobs: {}, dubs: {} };
        keep(held);
      }
      if (lang === held.language || held.dubs[lang]) {
        setShown(lang);
        return setPhase({ at: "done" });
      }
      if (held.reel.seconds > MAX_DUB_SECONDS) throw new DubError("too-long");
      if (!held.reel.voiced) throw new DubError("failed", "This reel has no spoken voices to dub.");
      const current = held;
      const result = await dubReel(
        current.reel,
        {
          source: current.language,
          target: lang,
          name: fileName({ title: current.title, language: current.language }, current.reel.ext).slice(0, 100),
          job: current.jobs[lang] ?? null,
          keep: (job) => {
            if (job) current.jobs[lang] = job;
            else delete current.jobs[lang];
          },
          onStep: (s: DubStep) => setPhase({ at: "working", ...s }),
        },
        signal,
      );
      signal.throwIfAborted();
      keep({ ...current, dubs: { ...current.dubs, [lang]: result } });
      setShown(lang);
      setPhase({ at: "done" });
    } catch (e) {
      if (signal.aborted) return;
      const message =
        e instanceof DubError
          ? `${DUB_PROBLEMS[e.code] ?? DUB_PROBLEMS.unavailable}${e.detail ? ` (${e.detail})` : ""}`
          : "The reel could not be recorded on this device. You can still make an Export Comic.";
      setPhase({ at: "error", message, target: lang });
    } finally {
      if (run.current === control) busy.current = false;
      // recordReel closes it; this covers the paths that never got that far.
      if (audio && audio.state !== "closed") void audio.close().catch(() => undefined);
    }
  };

  const cancel = () => {
    const started = phase.at === "working" && phase.step >= 3;
    run.current?.abort();
    busy.current = false;
    setNotice(started ? "Cancelled. Sarvam may still bill a dub that had already started; choosing the same language again picks up that job." : "Cancelled.");
    setPhase({ at: "setup" });
  };

  if (comic) return <ComicDialog onClose={onClose} />;

  const name = (l: Lang) => LANGUAGE_NAMES[l].english;
  const file = video && session ? new File([video], fileName({ title: session.title, language: shown }, dubbed ? "mp4" : session.reel.ext), { type: video.type }) : null;
  const canShare = Boolean(file && typeof navigator !== "undefined" && navigator.canShare?.({ files: [file] }));
  const original = session && (
    <Button icon={<Download size={18} aria-hidden />} onClick={() => save(session.reel.blob, fileName({ title: session.title, language: session.language }, session.reel.ext))}>
      Download original ({name(session.language)})
    </Button>
  );
  const dubbing = target !== source;
  const tooLong = session && session.reel.seconds > MAX_DUB_SECONDS;
  const steps = ["Recording your stage reel", "Sending to dubbing studio", `Dubbing into ${name(target)}`, "Ready to watch & share"];

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} keepOpen={working} title="Story Reel" description="A vertical video of this story, dubbed into another language if you like.">
      {!supported ? (
        <div className="grid gap-3">
          <p className="text-body">This browser cannot record video. Try a current Chrome, Edge, Firefox or Safari, or make a comic of the story instead.</p>
          <Button look="primary" icon={<BookOpen size={18} aria-hidden />} onClick={() => setComic(true)}>
            Export Comic instead
          </Button>
        </div>
      ) : phase.at === "working" ? (
        <div className="grid gap-4">
          <ol className="grid gap-2" aria-live="polite">
            {steps.map((label, i) => {
              const n = i + 1;
              if (!dubbing && (n === 2 || n === 3)) return null;
              return (
                <li key={label} aria-current={n === phase.step ? "step" : undefined} className={cx("flex items-center gap-3 rounded-btn border px-3 py-2.5 text-body", n === phase.step ? "border-focus bg-surface-2 font-bold" : "border-line text-text-2")}>
                  {n < phase.step ? <Check size={18} className="text-ok" aria-hidden /> : n === phase.step ? <LoaderCircle size={18} className="animate-spin motion-reduce:animate-none" aria-hidden /> : <span aria-hidden className="size-[18px]" />}
                  <span className="min-w-0 flex-1">
                    {label}
                    {n === phase.step && phase.note && <span className="block text-meta font-medium text-text-2">{phase.note}</span>}
                  </span>
                </li>
              );
            })}
          </ol>
          <p className="text-meta text-text-2">Recording runs in real time. Dubbing usually takes a few minutes.</p>
          <Button onClick={cancel}>Cancel</Button>
        </div>
      ) : (
        <div className="grid gap-4">
          {phase.at === "error" && (
            <div role="alert" className="grid gap-2 rounded-card border border-line-strong bg-surface-2 p-4">
              <p className="text-body font-bold">{phase.message}</p>
              <div className="flex flex-wrap gap-2">
                <Button look="primary" icon={<RotateCcw size={18} aria-hidden />} onClick={() => void go(phase.target)}>
                  Retry
                </Button>
                {original}
                {!session && (
                  <Button icon={<BookOpen size={18} aria-hidden />} onClick={() => setComic(true)}>
                    Export Comic instead
                  </Button>
                )}
              </div>
            </div>
          )}
          {notice && (
            <p role="status" className="text-meta font-semibold">
              {notice}
            </p>
          )}

          {session && videoUrl && (
            <section aria-label="Preview" className="grid gap-2">
              <video key={videoUrl} src={videoUrl} controls playsInline className="mx-auto max-h-[46dvh] max-w-full rounded-card bg-black">
                {vttUrl && <track kind="subtitles" src={vttUrl} srcLang={shown} label={LANGUAGE_NAMES[shown].native} />}
              </video>
              {Object.keys(session.dubs).length > 0 && (
                <div role="group" aria-label="Version" className="flex flex-wrap justify-center gap-2">
                  {[session.language, ...(Object.keys(session.dubs) as Lang[])].map((l) => (
                    <Button key={l} aria-pressed={shown === l} look={shown === l ? "primary" : "secondary"} onClick={() => setShown(l)}>
                      {LANGUAGE_NAMES[l].native}
                    </Button>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap justify-center gap-2">
                <Button look="primary" icon={<Download size={18} aria-hidden />} onClick={() => file && save(file, file.name)}>
                  Download
                </Button>
                {canShare && (
                  <Button icon={<Share2 size={18} aria-hidden />} onClick={() => void navigator.share({ files: [file!], title: session.title }).catch(() => undefined)}>
                    Share
                  </Button>
                )}
                {dubbed?.srt && <Button onClick={() => save(new Blob([dubbed.srt!], { type: "application/x-subrip" }), fileName({ title: session.title, language: shown }, "srt"))}>Subtitles</Button>}
              </div>
              {session.reel.silent > 0 && <p className="text-meta text-text-2">{session.reel.silent} line(s) had no voice, so they appear only as captions (if captions are on).</p>}
            </section>
          )}

          <section aria-label="Export settings" className="grid gap-3 border-t border-line pt-3">
            <label className="grid gap-1.5">
              <span className="flex items-center gap-2 text-body font-bold">
                <Languages size={18} aria-hidden /> {session ? "Dub into another language" : "Reel language"}
              </span>
              <select value={target} onChange={(e) => setTarget(e.target.value as Lang)} className={BOX}>
                <option value={source}>Keep original · {name(source)} (no dubbing)</option>
                {LANG_CODES.filter((l) => l !== source).map((l) => (
                  <option key={l} value={l} disabled={!ready}>
                    Dub into {LANGUAGE_NAMES[l].native} · {name(l)}
                  </option>
                ))}
              </select>
            </label>
            {pickEnding && (
              <label className="grid gap-1.5">
                <span className="text-body font-bold">Ending</span>
                <select value={verdict} onChange={(e) => setVerdict(e.target.value as Verdict)} className={BOX}>
                  <option value="safe">{story?.question.safeLabel}</option>
                  <option value="unsafe">{story?.question.unsafeLabel}</option>
                </select>
              </label>
            )}
            <div>
              <Option label={`Captions on the video (in ${name(source)})`} checked={captions} onChange={setCaptions} />
              <Option label="Title card and end card" checked={cards} onChange={setCards} />
            </div>
            {dubbing && captions && <p className="text-meta text-text-2">Captions and cards stay in {name(source)}; only the voices are dubbed. Turn captions off for a cleaner dub.</p>}
            {!ready ? (
              <KeyPrompt why="You can record and download this reel in its original language for free. Dubbing into another language needs a Sarvam API key." />
            ) : (
              dubbing && (
                <p className="text-meta font-semibold">
                  Dubbing uses Sarvam credits: about ₹40 per minute of video, per language
                  {session ? ` (this reel: ${Math.ceil(session.reel.seconds)} s ≈ ${dubCredits(session.reel.seconds)} credits)` : ""}. Limit {MAX_DUB_SECONDS / 60} minutes.
                </p>
              )
            )}
            {dubbing && tooLong && <p className="text-meta font-semibold">{DUB_PROBLEMS["too-long"]}</p>}
            {!reusable && session && <p className="text-meta text-text-2">These settings changed, so the stage will be recorded again.</p>}
            <Button
              look="primary"
              icon={<Film size={18} aria-hidden />}
              disabled={dubbing && (!ready || Boolean(reusable && tooLong))}
              onClick={() => void go(target)}
            >
              {dubbing ? (session?.dubs[target] && reusable ? `Watch the ${name(target)} dub` : reusable ? `Dub into ${name(target)}` : `Record & dub into ${name(target)}`) : reusable ? "Watch the original" : "Record story reel"}
            </Button>
          </section>
        </div>
      )}
    </Dialog>
  );
}
