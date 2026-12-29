"use client";
/** The Stage Whisper drawer that opens under the cast, for one character. */
import { Drama, Ear, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { Entity, Lang } from "@/lib/contracts";
import { overlay } from "@/lib/companion/overlay";
import { CUE_MAX, useWhispers, whispers } from "@/lib/companion/whispers";
import { engine, useApp } from "@/lib/state/engine";
import { Button, cx } from "../common/Button";
import { AssetCanvas, SimpleShape } from "../stage/SmallCanvas";
import { MicInput } from "./MicInput";

const CHIPS: Partial<Record<Lang, string[]>> = {
  en: ["Secretly doubts the plan", "Acting brave while terrified", "Wants to protect the youngest one first"],
  hi: ["मन ही मन योजना पर शक है", "डर है, पर बहादुर बन रहा है", "सबसे छोटे को पहले बचाना चाहता है"],
  bn: ["মনে মনে পরিকল্পনায় সন্দেহ", "ভয় পেলেও সাহসী ভাব করছে", "সবার আগে ছোটটিকে বাঁচাতে চায়"],
  ta: ["திட்டத்தில் ரகசிய சந்தேகம்", "பயந்தாலும் தைரியமாக நடிக்கிறது", "முதலில் சிறியவரைக் காக்க விரும்புகிறது"],
};

export function WhisperDrawer({ who, onClose }: { who: Entity; onClose: () => void }) {
  const { story, mode, phase, paused, assetTick, language } = useApp();
  const { cards, weaving } = useWhispers();
  const card = cards[who.id];
  const [text, setText] = useState(card?.cue ?? "");
  const [keep, setKeep] = useState(card?.keep ?? false);
  const [note, setNote] = useState("");
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  if (!story) return null;
  const canWhisper = mode === "open" && phase !== "done";
  const canTalk = paused || phase === "done";
  const long = text.length > CUE_MAX;
  const seal = () => {
    if (!whispers.seal(who.id, who.nameLocal, text, keep)) return setNote("Write or say a cue first.");
    setText(text.trim().slice(0, CUE_MAX));
    setNote("");
  };
  return (
    <div role="group" aria-label={`Stage Whisper to ${who.nameLocal}`} className="mt-3 grid w-0 min-w-full grid-cols-[minmax(0,1fr)] gap-2.5 rounded-card border border-line-strong bg-surface-2 p-3">
      <div className="flex items-center gap-2.5">
        <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-[#fff8ea]">
          {engine.assets[who.assetId] ? <AssetCanvas assetId={who.assetId} story={story} tick={assetTick} size={38} /> : <SimpleShape size={30} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-body font-extrabold">Stage Whisper</span>
          <span lang={story.language} className="block text-meta text-text-2">
            to {who.nameLocal} · only they hear it
          </span>
        </span>
        <button type="button" aria-label="Close whisper" onClick={onClose} className="press grid size-11 shrink-0 place-items-center rounded-btn text-text-2 hover:text-text">
          <X size={18} aria-hidden />
        </button>
      </div>
      {card?.status === "played" && (
        <p className="rounded-btn border border-line bg-surface-1 px-3 py-2 text-meta">
          <b className="text-ok">Played out.</b> {card.nod || "They acted on your whisper."}
        </p>
      )}
      {card?.status === "armed" && (
        <p className="text-meta font-bold text-focus" role="status">
          {weaving ? "Armed. Slipping it into the next beat…" : "Armed. Waiting for the next beat."}
        </p>
      )}
      {canWhisper || card ? (
        <>
          <div className="flex gap-2">
            <textarea
              autoFocus
              rows={2}
              dir="auto"
              value={text}
              aria-label={`Secret cue for ${who.nameLocal}`}
              placeholder="A secret only they know… (any language, Hinglish too)"
              onChange={(e) => setText(e.target.value.slice(0, CUE_MAX + 40))}
              className="w-0 min-w-0 flex-1 resize-none rounded-btn border border-line-strong bg-surface-1 px-3 py-2 text-body outline-none placeholder:text-text-3 focus:border-focus"
            />
            <MicInput onText={(t) => setText(t.slice(0, CUE_MAX))} onStatus={setNote} />
          </div>
          {long && <p className="text-meta text-warn">Short secrets land best: only the first {CUE_MAX} characters are kept.</p>}
          <div className="flex flex-wrap gap-1.5">
            {(CHIPS[language ?? "en"] ?? CHIPS.en!).map((chip) => (
              <button key={chip} type="button" onClick={() => setText(chip)} className="press min-h-9 rounded-full border border-line-strong bg-surface-1 px-3 text-left text-meta font-semibold">
                {chip}
              </button>
            ))}
          </div>
          <label className="flex min-h-9 items-center gap-2 text-meta font-semibold">
            <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} className="size-4 accent-[var(--focus)]" />
            Keep it active for later beats too
          </label>
          <div className="flex flex-wrap gap-2">
            <Button look="primary" icon={<Ear size={16} aria-hidden />} disabled={!canWhisper || !text.trim()} onClick={seal}>
              {card?.status === "played" ? "Whisper again" : card ? "Rewrite" : "Seal the whisper"}
            </Button>
            {card && (
              <Button
                onClick={() => {
                  whispers.clear(who.id);
                  setText("");
                  setNote("Whisper removed.");
                }}
              >
                Remove
              </Button>
            )}
          </div>
        </>
      ) : (
        <p className="text-meta text-text-2">{mode === "drill" ? "A drill reads the page exactly, so it takes no whispers." : "The show is over, so there is no next beat to whisper into."}</p>
      )}
      {note && (
        <p role="status" className={cx("text-meta text-text-2")}>
          {note}
        </p>
      )}
      <Button icon={<Drama size={16} aria-hidden />} disabled={!canTalk} onClick={() => overlay.open({ kind: "green", who: who.id })}>
        {canTalk ? "Talk backstage" : "Pause the story to talk backstage"}
      </Button>
    </div>
  );
}
