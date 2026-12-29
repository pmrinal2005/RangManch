"use client";
import { motion } from "motion/react";
import { Check, Ear } from "lucide-react";
import { useState } from "react";
import { useWhispers } from "@/lib/companion/whispers";
import { WhisperDrawer } from "../companion/WhisperDrawer";
import { engine, useApp } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { cx } from "../common/Button";
import { VoiceControls } from "../voices/VoiceControls";
import { AssetCanvas, SimpleShape } from "./SmallCanvas";

export function CastRow() {
  const { story, assetTick, assetStatus, speaking, book, mode, paused, phase } = useApp();
  const { cards } = useWhispers();
  const [openId, setOpenId] = useState<string | null>(null);
  // The same person in other clothes is still one member of the cast.
  // Longer stories list everyone met in any chapter so far.
  const everyone = story ? [...story.entities, ...book.flatMap((c) => c.story.entities)].filter((m, i, all) => all.findIndex((o) => o.id === m.id) === i) : [];
  const cast = everyone.filter((m, i, all) => all.findIndex((o) => o.nameLocal === m.nameLocal) === i);
  const voice = story?.entities.find((m) => m.id === speaking)?.nameLocal;
  return (
    <section aria-label={S.panel.cast}>
      <h3 className="mb-3 text-body font-bold">{S.panel.cast}</h3>
      {!story ? (
        <p className="text-body text-text-2">{S.panel.waitingCast}</p>
      ) : (
        <ul className="flex flex-wrap items-end gap-x-3.5 gap-y-3">
          {cast.map((m, i) => {
            const size = m.hero ? 60 : 44;
            const talking = voice === m.nameLocal;
            const drawn = Boolean(engine.assets[m.assetId]);
            const ready = drawn || assetStatus[m.assetId] === "simple";
            return (
              <motion.li key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04, duration: 0.26 }} className="grid justify-items-center gap-1.5">
                <button
                  type="button"
                  aria-expanded={openId === m.id}
                  aria-label={`${m.nameLocal}: ${mode === "open" ? "Stage Whisper" : "options"}${cards[m.id] ? (cards[m.id].status === "armed" ? ", whisper armed" : ", whisper played") : ""}`}
                  onClick={() => setOpenId(openId === m.id ? null : m.id)}
                  className="press relative block rounded-full"
                  style={{ width: size, height: size }}
                >
                  {talking && <span aria-hidden className="ring-pulse absolute inset-0 rounded-full border-2 border-focus" />}
                  <span className={cx("grid size-full place-items-center overflow-hidden rounded-full border-2", ready ? "bg-[#fff8ea]" : "shimmer border-dashed", talking ? "border-focus" : ready ? "border-transparent" : "border-line-strong")}>
                    {drawn ? <AssetCanvas assetId={m.assetId} story={story} tick={assetTick} size={size - 8} /> : ready && <SimpleShape size={size - 14} />}
                  </span>
                  {cards[m.id] && (
                    <span aria-hidden className={cx("absolute -right-1.5 -top-1.5 grid size-6 place-items-center rounded-full border-2 border-surface-1 text-white", cards[m.id].status === "armed" ? "bg-[#b3261e]" : "bg-[#13794a]")}>
                      {cards[m.id].status === "armed" ? <Ear size={13} /> : <Check size={13} />}
                    </span>
                  )}
                </button>
                <span lang={story.language} className={cx("max-w-20 text-center text-meta", talking ? "font-bold text-focus" : m.hero ? "font-semibold text-text" : "text-text-2")}>
                  {m.nameLocal}
                  {talking && <span className="sr-only"> ({S.panel.speaking})</span>}
                </span>
              </motion.li>
            );
          })}
        </ul>
      )}
      {story && !openId && (mode === "open" ? phase !== "done" : paused || phase === "done") && <p className="mt-2 text-meta text-text-2">{mode === "open" ? "Tap a character to whisper a secret." : "Tap a character to visit the Green Room."}</p>}
      {story && cast.some((m) => m.id === openId) && <WhisperDrawer key={`${story.id}:${openId}`} who={cast.find((m) => m.id === openId)!} onClose={() => setOpenId(null)} />}
      <VoiceControls />
    </section>
  );
}
