"use client";
import { Check, LoaderCircle, Play, Sparkles, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { LANG_CODES, type Lang } from "@/lib/contracts";
import { useKeyReady, usePauseStage } from "@/lib/hooks/useStudio";
import { engine, useApp } from "@/lib/state/engine";
import { LANGUAGE_NAMES } from "@/lib/strings";
import { clearCreation, createVoice, deleteVoice, speakCloned, useCreation, voiceProblem } from "@/lib/voices/api";
import type { CheckedClip } from "@/lib/voices/clip";
import { PROMPTS } from "@/lib/voices/prompts";
import { myVoices, useMyVoices, type MyVoice } from "@/lib/voices/store";
import { Button, cx } from "../common/Button";
import { Dialog } from "../common/Dialog";
import { KeyPrompt } from "./KeyPrompt";
import { VoiceRecorder } from "./VoiceRecorder";

export const VoiceBadge = () => <span className="shrink-0 rounded-full border border-focus px-2 py-0.5 text-tiny font-bold text-focus">Your Voice</span>;

const SELECT = "h-11 rounded-btn border border-line-strong bg-surface-2 px-2 text-body outline-none focus:border-focus";

/** Plays one short line in a cloned voice, in any language. */
function usePreview() {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const player = useRef<{ audio: HTMLAudioElement; url: string } | null>(null);
  const run = useRef<AbortController | null>(null);
  const stop = useCallback(() => {
    run.current?.abort();
    player.current?.audio.pause();
    if (player.current) URL.revokeObjectURL(player.current.url);
    player.current = null;
  }, []);
  useEffect(() => stop, [stop]);
  const play = useCallback(
    async (voice: MyVoice, lang: Lang) => {
      stop();
      const control = (run.current = new AbortController());
      setBusy(voice.id);
      setError("");
      try {
        const data = await speakCloned(voice, PROMPTS[lang].hear, lang, control.signal);
        if (control.signal.aborted) return;
        const url = URL.createObjectURL(new Blob([data], { type: "audio/mpeg" }));
        player.current = { url, audio: new Audio(url) };
        await player.current.audio.play().catch(() => setError("Tap the preview button again to hear it."));
      } catch (e) {
        if (!control.signal.aborted) setError(voiceProblem(e));
      }
      if (!control.signal.aborted) setBusy(null);
    },
    [stop],
  );
  return { play, busy, error };
}

function VoiceRow({ voice, narrator, lang, preview }: { voice: MyVoice; narrator: boolean; lang: Lang; preview: ReturnType<typeof usePreview> }) {
  const [sure, setSure] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [problem, setProblem] = useState("");
  const remove = async () => {
    setDeleting(true);
    setProblem("");
    try {
      await deleteVoice(voice);
      engine.toast(`${voice.name}'s voice was deleted.`);
    } catch (e) {
      setProblem(voiceProblem(e));
      setDeleting(false);
    }
  };
  return (
    <li className={cx("grid gap-2 rounded-card border-2 p-3", narrator ? "border-focus bg-surface-2" : "border-line")}>
      <div className="flex flex-wrap items-center gap-2">
        <span dir="auto" className="min-w-0 flex-1 truncate text-body font-extrabold">
          {voice.name}
        </span>
        <VoiceBadge />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button look={narrator ? "secondary" : "primary"} aria-pressed={narrator} onClick={() => myVoices.setNarrator(narrator ? null : voice.id)} icon={narrator ? <Check size={16} aria-hidden /> : undefined}>
          {narrator ? "Storyteller now" : "Use as storyteller"}
        </Button>
        <Button disabled={preview.busy !== null} onClick={() => void preview.play(voice, lang)} icon={preview.busy === voice.id ? <LoaderCircle size={16} className="animate-spin motion-reduce:animate-none" aria-hidden /> : <Play size={16} aria-hidden />}>
          Preview
        </Button>
        <Button look="quiet" aria-label={`Delete ${voice.name}`} disabled={deleting} onClick={() => setSure(true)} icon={<Trash2 size={16} aria-hidden />}>
          Delete
        </Button>
      </div>
      {sure && (
        <div role="alertdialog" aria-label="Delete this voice?" className="rounded-btn border border-line-strong p-3">
          <p className="text-body font-bold">Delete {voice.name}&apos;s voice for good?</p>
          <p className="text-meta text-text-2">It is removed from Sarvam and from this browser. This cannot be undone.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button look="quiet" onClick={() => setSure(false)}>
              Keep it
            </Button>
            <Button look="primary" disabled={deleting} onClick={() => void remove()}>
              {deleting ? "Deleting…" : "Yes, delete"}
            </Button>
          </div>
          {problem && (
            <div role="alert" className="mt-2 grid justify-items-start gap-1 text-meta font-semibold">
              <p>{problem}</p>
              <Button look="quiet" onClick={() => myVoices.remove(voice.id)}>
                Only forget it on this device (it stays in the Sarvam account)
              </Button>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

export function VoiceStudio({ onClose }: { onClose: () => void }) {
  usePauseStage();
  const { language } = useApp();
  const ready = useKeyReady();
  const { voices, narrator } = useMyVoices();
  const creation = useCreation();
  const preview = usePreview();
  const [hearIn, setHearIn] = useState<Lang>(language ?? "hi");
  const [readIn, setReadIn] = useState<Lang>(language ?? "hi");
  const [name, setName] = useState("");
  const [clip, setClip] = useState<CheckedClip | null>(null);
  const [consent, setConsent] = useState(false);
  const [recording, setRecording] = useState(false);
  const [adding, setAdding] = useState(() => myVoices.get().voices.length === 0);
  const made = creation.made;
  const played = useRef<string | null>(null);
  const { play } = preview;

  // The instant "that sounds like me" moment.
  useEffect(() => {
    if (made && played.current !== made.id) {
      played.current = made.id;
      void play(made, readIn);
    }
  }, [made, play, readIn]);
  useEffect(() => () => void clearCreation(), []);

  const language_ = (value: Lang, set: (l: Lang) => void, label: string) => (
    <select aria-label={label} value={value} onChange={(e) => set(e.target.value as Lang)} className={SELECT}>
      {LANG_CODES.map((c) => (
        <option key={c} value={c}>
          {LANGUAGE_NAMES[c].native} · {LANGUAGE_NAMES[c].english}
        </option>
      ))}
    </select>
  );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} keepOpen={recording || Boolean(creation.name)} title="My Voices · Apni Awaaz" description="Let Dadi, Papa, a teacher or you tell the story, in any of 11 languages.">
      <div className="grid gap-4">
        {!ready && <KeyPrompt why="Record 10–15 seconds once, and that familiar voice can tell your stories in Hindi, Tamil, Bengali, Odia, English and more. It needs a Sarvam API key. The standard voices and showcases work as usual without one." />}

        {voices.length > 0 && (
          <section aria-label="Saved voices" className="grid gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-meta font-semibold text-text-2">Preview language</span>
              {language_(hearIn, setHearIn, "Preview language")}
            </div>
            <ul className="grid gap-2">
              {voices.map((v) => (
                <VoiceRow key={v.id} voice={v} narrator={narrator === v.id} lang={hearIn} preview={preview} />
              ))}
            </ul>
            {narrator && (
              <Button onClick={() => myVoices.setNarrator(null)}>Switch back to the standard storyteller</Button>
            )}
          </section>
        )}
        {preview.error && (
          <p role="alert" className="text-meta font-semibold">
            {preview.error}
          </p>
        )}

        {creation.name && (
          <p role="status" className="flex items-center gap-3 rounded-card border border-focus bg-surface-2 p-4 text-body font-bold">
            <LoaderCircle size={20} className="animate-spin motion-reduce:animate-none" aria-hidden />
            Warming up {creation.name}&apos;s voice…
          </p>
        )}
        {made && !creation.name && voices.some((v) => v.id === made.id) && (
          <div role="status" className="rounded-card border border-focus bg-surface-2 p-4">
            <p className="flex items-center gap-2 text-body font-bold">
              <Sparkles size={18} aria-hidden /> {made.name}&apos;s voice is ready.
            </p>
            <p className="text-meta text-text-2">Press Preview to hear it again, or make it the storyteller above.</p>
          </div>
        )}
        {creation.error && (
          <p role="alert" className="rounded-btn border border-line-strong p-3 text-meta font-semibold">
            {creation.error}
          </p>
        )}

        {ready && !adding && !creation.name && (
          <Button
            look="primary"
            onClick={() => {
              clearCreation();
              setName("");
              setClip(null);
              setConsent(false);
              setAdding(true);
            }}
          >
            Record a new voice
          </Button>
        )}

        {ready && adding && (
          <form
            // Hidden, not removed, while creating: a failed try keeps the recording.
            className={cx("gap-3 border-t border-line pt-4", creation.name ? "hidden" : "grid")}
            onSubmit={(e) => {
              e.preventDefault();
              if (!clip || !consent || !name.trim() || creation.name) return;
              void createVoice(clip.blob, name.trim(), readIn).then((ok) => ok && setAdding(false));
            }}
          >
            <label className="grid gap-1.5">
              <span className="text-body font-bold">Whose voice is this?</span>
              <input type="text" value={name} maxLength={30} dir="auto" autoComplete="off" onChange={(e) => setName(e.target.value)} placeholder="Dadi Maa, Papa, My Voice…" className="h-12 rounded-btn border border-line-strong bg-surface-2 px-3.5 text-body outline-none focus:border-focus" />
            </label>
            <div className="rounded-card border border-line bg-surface-2 p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-meta font-bold">Read this aloud, or say anything you like</span>
                {language_(readIn, setReadIn, "Language you will speak")}
              </div>
              <p lang={readIn} className="text-body leading-7">
                {PROMPTS[readIn].read}
              </p>
            </div>
            <VoiceRecorder onClip={setClip} onRecording={setRecording} />
            <label className="flex cursor-pointer items-start gap-3 text-body">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 size-5 shrink-0" />
              <span>This is my own voice, or I have this person&apos;s permission to use it here.</span>
            </label>
            <p className="text-meta text-text-2">The clip is sent to Sarvam to make a voice, which reads story lines only when you choose it. This app keeps no copy of the recording. You can delete the voice at any time. Creating and speaking use Sarvam credits.</p>
            <Button type="submit" look="primary" disabled={!clip || !consent || !name.trim() || Boolean(creation.name)} icon={<Sparkles size={18} aria-hidden />}>
              Create this voice
            </Button>
          </form>
        )}
      </div>
    </Dialog>
  );
}
