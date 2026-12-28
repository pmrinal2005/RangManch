"use client";
import { AudioLines } from "lucide-react";
import { useApp } from "@/lib/state/engine";
import { openLayer } from "@/lib/studio";
import { myVoices, useMyVoices } from "@/lib/voices/store";
import { Button } from "../common/Button";
import { VoiceBadge } from "./VoiceStudio";

const SELECT = "h-11 min-w-0 rounded-btn border border-line-strong bg-surface-2 px-2 text-body outline-none focus:border-focus";

/** Under the cast: who tells the story, and (optionally) which character borrows a familiar voice. */
export function VoiceControls() {
  const { story, scenes } = useApp();
  const { voices, narrator, cast } = useMyVoices();
  // Only those who actually have lines.
  const speaking = new Set([story?.question.asker, ...Object.values(scenes).flatMap((s) => s.lines.map((l) => l.who))]);
  const people = story ? story.entities.filter((m, i, all) => speaking.has(m.id) && all.findIndex((o) => o.id === m.id) === i) : [];
  const lines = Object.values(scenes).flatMap((s) => s.lines);
  const noNarration = Boolean(narrator) && lines.length > 0 && !lines.some((l) => l.who === "narrator");
  const picker = (label: string, value: string | null, standard: string, set: (id: string | null) => void) => (
    <label className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] items-center gap-2 text-meta font-semibold">
      <span dir="auto" className="truncate">
        {label}
      </span>
      <select value={value ?? ""} onChange={(e) => set(e.target.value || null)} className={SELECT}>
        <option value="">{standard}</option>
        {voices.map((v) => (
          <option key={v.id} value={v.id}>
            {v.name} (Your Voice)
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <div className="mt-3 grid gap-2 border-t border-line pt-3">
      {voices.length > 0 && (
        <>
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-meta font-bold">Voices</h4>
            {(narrator || Object.keys(cast).length > 0) && <VoiceBadge />}
          </div>
          {picker("Narrator", narrator, "Standard storyteller", (id) => myVoices.setNarrator(id))}
          {noNarration && <p className="text-meta text-text-2">This story has no narration lines so far. Give a character the familiar voice below to hear it.</p>}
          {people.length > 0 && (
            <details>
              <summary className="cursor-pointer py-1 text-meta text-text-2">Give a character a familiar voice</summary>
              <div className="mt-2 grid gap-2">
                {people.map((m) => (
                  <div key={m.id}>{picker(m.nameLocal, cast[m.id] ?? null, "Cast voice", (id) => myVoices.setCast(m.id, id))}</div>
                ))}
              </div>
            </details>
          )}
        </>
      )}
      <Button look="quiet" className="!justify-start !px-2" icon={<AudioLines size={18} aria-hidden />} onClick={() => openLayer("voices")}>
        {voices.length ? "Manage My Voices" : "Hear this in your own voice"}
      </Button>
    </div>
  );
}
