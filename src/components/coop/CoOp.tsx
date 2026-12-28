"use client";
import { Mic } from "lucide-react";
import { useEffect, useState } from "react";
import { engine, useApp } from "@/lib/state/engine";
import { PLAYER_COLORS, turnOf } from "@/lib/state/journey";
import { WORDS } from "@/lib/story/words";
import { LANGUAGE_NAMES } from "@/lib/strings";
import { Button, cx } from "../common/Button";

/** Both players in the stage header; the one whose turn it is stands out. */
export function PlayerBadges() {
  const { coop, chapter, totalChapters } = useApp();
  if (!coop) return null;
  const turn = turnOf(chapter, totalChapters);
  return (
    <ul aria-label="Players" className="flex flex-wrap items-center justify-center gap-2 px-3 pb-2">
      {coop.players.map((p, i) => (
        <li
          key={i}
          aria-current={i === turn ? "true" : undefined}
          className={cx("flex items-center gap-2 rounded-full border-2 px-3 py-1 text-meta font-bold", i !== turn && "opacity-55")}
          style={{ borderColor: PLAYER_COLORS[i] }}
        >
          <span aria-hidden className="size-2.5 rounded-full" style={{ background: PLAYER_COLORS[i] }} />
          <span dir="auto">{p.name}</span>
          <span lang={p.lang} className="font-semibold text-text-2">
            {LANGUAGE_NAMES[p.lang].native}
          </span>
          {i === turn && <span className="sr-only">(their turn)</span>}
        </li>
      ))}
    </ul>
  );
}

/** Covers the stage at a fork until the right person has the mic. */
export function HandOff({ onReady }: { onReady: () => void }) {
  const { coop, chapter, totalChapters, decisions, story } = useApp();
  const turn = turnOf(chapter, totalChapters);
  const player = coop?.players[turn];
  const last = decisions[decisions.length - 1];
  const [recap, setRecap] = useState("");
  const lang = player?.lang;
  useEffect(() => {
    let live = true;
    if (last && lang && last.lang !== lang) void engine.bridge(last.label, last.lang).then((t) => live && setRecap(t));
    return () => {
      live = false;
    };
  }, [last, lang]);
  if (!coop || !player || !story) return null;
  return (
    <div role="dialog" aria-label={`Pass the mic to ${player.name}`} className="absolute inset-0 z-30 grid place-items-center overflow-y-auto rounded-stage bg-[#1a141f]/90 p-4 text-center text-white">
      <div className="grid justify-items-center gap-3">
        <span className="grid size-20 place-items-center rounded-full text-[#1b0f06]" style={{ background: PLAYER_COLORS[turn] }}>
          <Mic size={34} strokeWidth={2} aria-hidden />
        </span>
        <p lang={player.lang} className="text-[22px] font-extrabold !leading-[1.5]">
          {WORDS[player.lang].pass(player.name)}
        </p>
        <p className="text-body font-bold">
          Pass the mic to {player.name}: {LANGUAGE_NAMES[player.lang].english}
        </p>
        {last && (
          <div className="max-w-[300px] rounded-btn bg-white/10 px-3 py-2 text-meta !leading-[1.6]">
            <p>
              {last.player ?? "Last turn"} chose: <span lang={last.lang}>“{last.label}”</span>
            </p>
            {recap && last.lang !== player.lang && <p lang={player.lang}>“{recap}”</p>}
          </div>
        )}
        <Button look="primary" onClick={onReady}>
          I&apos;m {player.name}, ready
        </Button>
      </div>
    </div>
  );
}
