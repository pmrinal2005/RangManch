"use client";
import { motion } from "motion/react";
import { engine, useApp } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { Card } from "../common/Card";
import { cx } from "../common/Button";
import { AssetCanvas } from "./SmallCanvas";

export function CastRow() {
  const { story, assetTick, speaking } = useApp();
  if (!story) {
    return (
      <Card title={S.panel.cast} id="cast">
        <p className="text-body text-text-2">{S.panel.waitingCast}</p>
      </Card>
    );
  }
  // The same person in other clothes is still one member of the cast.
  const cast = story.cast.filter((m, i, all) => all.findIndex((o) => o.name === m.name) === i);
  const voice = story.cast.find((m) => m.id === speaking)?.name;
  return (
    <Card title={S.panel.cast} id="cast">
      <ul className="flex flex-wrap items-end gap-x-4 gap-y-3">
        {cast.map((m, i) => {
          const size = m.hero ? 68 : 48;
          const talking = voice === m.name;
          const ready = Boolean(engine.assets[m.assetId]);
          return (
            <motion.li key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04, duration: 0.26 }} className="grid justify-items-center gap-1.5">
              <span className="relative block" style={{ width: size, height: size }}>
                {talking && <span aria-hidden className="ring-pulse absolute inset-0 rounded-full border-2 border-violet" />}
                <span className={cx("grid size-full place-items-center overflow-hidden rounded-full border-2", ready ? "bg-[#fff8ea]" : "shimmer border-dashed", talking ? "border-violet" : ready ? "border-transparent" : "border-line-strong")}>
                  {ready && <AssetCanvas assetId={m.assetId} story={story} tick={assetTick} size={size - 8} />}
                </span>
              </span>
              <span lang={story.language} className={cx("max-w-20 text-center text-meta", m.hero ? "font-semibold text-text" : "text-text-2")}>
                {m.name}
                {talking && <span className="sr-only"> ({S.panel.speaking})</span>}
              </span>
            </motion.li>
          );
        })}
      </ul>
    </Card>
  );
}
