"use client";
import { Check, CircleDashed, PenLine, ScanText, ShieldCheck, Shapes, Wrench, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { engine, useApp } from "@/lib/state/engine";
import type { AssetStatus } from "@/lib/state/machine";
import { S } from "@/lib/strings";
import { Card } from "../common/Card";
import { cx } from "../common/Button";
import { Skeleton } from "../common/Skeleton";
import { AssetCanvas } from "./SmallCanvas";

const ICON: Record<AssetStatus, LucideIcon> = { queued: CircleDashed, drawing: PenLine, checking: ScanText, ready: Check, repairing: Wrench, simple: Shapes };
/** Three real stages: asked for, drawn, approved. No invented percentages. */
const STAGE: Record<AssetStatus, number> = { queued: 0, drawing: 1, checking: 2, repairing: 2, ready: 3, simple: 3 };

export function DrawingQueue() {
  const { story, assetOrder, assetStatus, assetTick, mode } = useApp();
  if (!story) {
    return (
      <Card title={S.panel.now} id="queue">
        <Skeleton className="mx-auto mb-4 size-40 rounded-card" />
        <Skeleton className="mb-2 h-11 rounded-btn" />
        <Skeleton className="h-11 rounded-btn" />
      </Card>
    );
  }
  const nameOf = (id: string) => story.cast.find((m) => m.assetId === id)?.name ?? "";
  const busy = assetOrder.filter((id) => !["ready", "simple"].includes(assetStatus[id]));
  const reviewed = assetOrder.filter((id) => mode === "drill" && engine.assets[id]?.asset.reviewed && !engine.assets[id]?.asset.face);
  // The newest arrival that is still being worked on, otherwise whatever is next.
  const focus = busy.find((id) => assetStatus[id] === "checking") ?? busy.find((id) => engine.assets[id]) ?? busy.find((id) => assetStatus[id] !== "queued") ?? busy[0];

  if (!busy.length) {
    return (
      <Card>
        <p className="flex items-center gap-3 text-body font-semibold">
          <span className="grid size-7 place-items-center rounded-full bg-ok text-bg">
            <Check size={16} strokeWidth={3} aria-hidden />
          </span>
          {S.panel.allReady}
        </p>
        {reviewed.length > 0 && (
          <ul className="mt-4 grid gap-2">
            {reviewed.map((id) => (
              <li key={id} className="flex items-center gap-3">
                <span className="rounded-chip bg-white">
                  <AssetCanvas assetId={id} story={story} tick={assetTick} size={40} />
                </span>
                <span lang={story.language} className="flex-1 text-body">
                  {nameOf(id)}
                </span>
                <span className="inline-flex items-center gap-1.5 text-meta font-medium text-ok">
                  <ShieldCheck size={16} strokeWidth={1.75} aria-hidden />
                  {S.reviewed}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    );
  }
  return (
    <Card title={S.panel.now} id="queue">
      <div className="mx-auto mb-4 grid size-40 place-items-center overflow-hidden rounded-card bg-[#fff8ea]">
        {focus && engine.assets[focus] ? (
          <AssetCanvas key={focus} assetId={focus} story={story} tick={0} size={148} sketch />
        ) : (
          <span className="shimmer grid size-full place-items-center rounded-card border-2 border-dashed border-[#b9a98c] text-[#6b5c43]">
            <PenLine size={32} strokeWidth={1.75} aria-hidden />
          </span>
        )}
      </div>
      <ul className="grid gap-1">
        <AnimatePresence initial={false}>
          {assetOrder.map((id) => {
            const status = assetStatus[id];
            const Icon = ICON[status];
            return (
              <motion.li key={id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.26 }} className="flex items-center gap-3 py-1.5">
                <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-chip bg-[#fff8ea]">
                  {engine.assets[id] ? <AssetCanvas assetId={id} story={story} tick={assetTick} size={36} /> : <span className="shimmer size-7 rounded-lg border-2 border-dashed border-[#b9a98c]" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span lang={story.language} className="truncate text-body font-medium">
                      {nameOf(id)}
                    </span>
                    <span className={cx("inline-flex shrink-0 items-center gap-1.5 text-meta", status === "ready" ? "text-ok" : status === "simple" || status === "repairing" ? "text-warn" : "text-text-2")}>
                      <Icon size={14} strokeWidth={2} aria-hidden />
                      {S.asset[status]}
                    </span>
                  </span>
                  <span aria-hidden className="mt-1 flex gap-1">
                    {[1, 2, 3].map((n) => (
                      <span key={n} className={cx("h-1 flex-1 rounded-full", n <= STAGE[status] ? (status === "ready" ? "bg-ok" : "bg-accent") : "bg-line-strong")} />
                    ))}
                  </span>
                </span>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
    </Card>
  );
}
