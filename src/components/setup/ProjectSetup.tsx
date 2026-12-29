"use client";
import { AudioLines, Play } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { LENGTH_PLAN, LENGTHS, MAX_NAME, preferredAspect, rememberAspect, scenesIn, type Length } from "@/lib/format";
import { LANG_CODES, type Lang } from "@/lib/contracts";
import type { Setup } from "@/lib/state/engine";
import { PLAYER_COLORS, type Coop } from "@/lib/state/journey";
import { LANGUAGE_NAMES, S } from "@/lib/strings";
import { openLayer } from "@/lib/studio";
import { myVoices, useMyVoices } from "@/lib/voices/store";
import { Button, cx } from "../common/Button";
import { Dialog } from "../common/Dialog";
import { AspectPicker } from "./AspectPicker";

export type SetupKind = "story" | "drill" | "showcase";

/** Who tells it: the standard storyteller, or one of the visitor's own voices. */
function StorytellerChoice() {
  const { voices, narrator } = useMyVoices();
  return (
    <div className="grid gap-1.5">
      <label htmlFor="storyteller-voice" className="text-body font-bold">
        Storyteller voice
      </label>
      <div className="flex flex-wrap gap-2">
        <select id="storyteller-voice" value={narrator ?? ""} onChange={(e) => myVoices.setNarrator(e.target.value || null)} className="h-11 min-w-0 flex-1 rounded-btn border border-line-strong bg-surface-2 px-2 text-body outline-none focus:border-focus">
          <option value="">Rangmanch storyteller</option>
          {voices.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name} (Your Voice)
            </option>
          ))}
        </select>
        <Button icon={<AudioLines size={16} aria-hidden />} onClick={() => openLayer("voices")}>
          My Voices
        </Button>
      </div>
    </div>
  );
}

/** Shown before the stage opens: name, canvas and length. Mount it to open it. */
export function ProjectSetup({ kind, subtitle, onStart, onCancel }: { kind: SetupKind; subtitle?: string; onStart: (setup: Setup) => void; onCancel: () => void }) {
  const [name, setName] = useState("");
  const [aspect, setAspect] = useState(preferredAspect);
  const [length, setLength] = useState<Length>("short");
  const [together, setTogether] = useState(false);
  const [players, setPlayers] = useState<Coop["players"]>([
    { name: "", lang: "hi" },
    { name: "", lang: "en" },
  ]);
  const player = (i: number, patch: Partial<Coop["players"][number]>) => setPlayers((list) => list.map((p, n) => (n === i ? { ...p, ...patch } : p)) as Coop["players"]);
  const start = () => {
    rememberAspect(aspect);
    const coop: Coop | null = together && kind === "story" ? { players: players.map((p, i) => ({ lang: p.lang, name: p.name.trim() || `Player ${i + 1}` })) as Coop["players"] } : null;
    onStart({ name, aspect, length, coop });
  };
  const action = kind === "showcase" ? S.setup.watch : kind === "drill" ? S.setup.drill : S.setup.start;

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onCancel()}
      title={S.setup.title}
      description={kind === "showcase" ? S.setup.showcaseHint : S.setup.hint}
      width="md:w-[min(680px,94vw)]"
      footer={
        <>
          <Button look="quiet" onClick={onCancel}>
            {S.cancel}
          </Button>
          <Button look="primary" icon={<Play size={18} strokeWidth={2} fill="currentColor" aria-hidden />} onClick={start}>
            {action}
          </Button>
        </>
      }
    >
      <form
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          start();
        }}
      >
        {subtitle && <p className="text-body font-bold">{subtitle}</p>}
        {kind !== "showcase" && (
          <label className="grid gap-1.5">
            <span className="text-body font-bold">
              {S.setup.name} <span className="font-medium text-text-2">({S.setup.optional})</span>
            </span>
            <input
              type="text"
              value={name}
              maxLength={MAX_NAME}
              onChange={(e) => setName(e.target.value)}
              placeholder={S.setup.namePlaceholder}
              dir="auto"
              autoComplete="off"
              className="h-12 w-full rounded-btn border border-line-strong bg-surface-2 px-3.5 text-body outline-none placeholder:text-text-3 focus:border-focus"
            />
          </label>
        )}
        {kind === "story" && (
          <fieldset>
            <legend className="mb-2 text-body font-bold">Players</legend>
            <div className="grid grid-cols-2 gap-2">
              {[false, true].map((two) => (
                <label key={String(two)} className={cx("press cursor-pointer rounded-card border-2 px-3 py-2.5 has-focus-visible:outline-2 has-focus-visible:outline-focus", together === two ? "border-focus bg-surface-2" : "border-line hover:border-line-strong")}>
                  <input
                    type="radio"
                    name="players"
                    className="sr-only"
                    checked={together === two}
                    onChange={() => {
                      setTogether(two);
                      // Taking turns needs more than one choice.
                      if (two && length === "short") setLength("medium");
                    }}
                  />
                  <span className="block text-body font-extrabold">{two ? "Co-Op (2 players)" : "Solo"}</span>
                  <span className="mt-0.5 block text-meta text-text-2">{two ? "Pass the mic, any two languages" : "One storyteller"}</span>
                </label>
              ))}
            </div>
            {together && (
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {players.map((p, i) => (
                  <div key={i} className="grid gap-2 rounded-card border-2 p-3" style={{ borderColor: PLAYER_COLORS[i] }}>
                    <input
                      type="text"
                      aria-label={`Player ${i + 1} name`}
                      placeholder={`Player ${i + 1}`}
                      value={p.name}
                      maxLength={20}
                      dir="auto"
                      autoComplete="off"
                      onChange={(e) => player(i, { name: e.target.value })}
                      className="h-11 w-full rounded-btn border border-line-strong bg-surface-2 px-3 text-body outline-none focus:border-focus"
                    />
                    <select
                      aria-label={`Player ${i + 1} language`}
                      value={p.lang}
                      onChange={(e) => player(i, { lang: e.target.value as Lang })}
                      className="h-11 w-full rounded-btn border border-line-strong bg-surface-2 px-2 text-body outline-none focus:border-focus"
                    >
                      {LANG_CODES.map((c) => (
                        <option key={c} value={c}>
                          {LANGUAGE_NAMES[c].native} · {LANGUAGE_NAMES[c].english}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            )}
            <Link href="/room" onClick={onCancel} className="press mt-2 inline-flex min-h-11 items-center text-meta font-bold text-focus underline">
              Friends far away? Invite them to a private room
            </Link>
          </fieldset>
        )}
        <AspectPicker value={aspect} onChange={setAspect} />
        <StorytellerChoice />
        {kind === "story" && (
          <fieldset>
            <legend className="mb-2 text-body font-bold">{S.setup.length}</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {LENGTHS.filter((id) => !together || id !== "short").map((id) => {
                const plan = LENGTH_PLAN[id];
                const on = id === length;
                return (
                  <label key={id} className={cx("press cursor-pointer rounded-card border-2 px-3 py-2.5 has-focus-visible:outline-2 has-focus-visible:outline-focus", on ? "border-focus bg-surface-2" : "border-line hover:border-line-strong")}>
                    <input type="radio" name="length" className="sr-only" checked={on} onChange={() => setLength(id)} />
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="text-body font-extrabold">{plan.name}</span>
                      <span className="text-tiny font-semibold text-text-2">{plan.minutes}</span>
                    </span>
                    <span className="mt-0.5 block text-meta text-text-2">{S.setup.lengthHint(scenesIn(id), plan.chapters)}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}
        {kind === "drill" && <p className="text-meta text-text-2">{S.setup.drillLength}</p>}
      </form>
    </Dialog>
  );
}
