"use client";
import { Check, RotateCcw, Search, ShieldCheck, Sparkles, TriangleAlert, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { engine, useApp } from "@/lib/state/engine";
import type { AssetStatus } from "@/lib/state/machine";
import { S } from "@/lib/strings";
import { cx } from "../common/Button";
import { Skeleton } from "../common/Skeleton";
import { AssetCanvas, SimpleShape } from "./SmallCanvas";

const ICON: Record<AssetStatus, LucideIcon | null> = { queued: null, drawing: Sparkles, checking: Search, ready: Check, repairing: RotateCcw, simple: TriangleAlert };
const PAPER = "bg-[#fff8ea]";

/** What is on the easel right now, then everything else. Real stages only. */
export function DrawingQueue({ compact }: { compact?: boolean }) {
  const { story, assetOrder, assetStatus, assetTick, mode } = useApp();
  const title = <h3 className="mb-3 text-body font-bold">{S.panel.now}</h3>;
  if (!story) {
    return (
      <section aria-label={S.panel.now}>
        {title}
        {!compact && <Skeleton className="mb-3 h-36 rounded-card" />}
        <Skeleton className="mb-2 h-11 rounded-btn" />
        <Skeleton className="h-11 rounded-btn" />
      </section>
    );
  }
  const nameOf = (id: string) => story.entities.find((m) => m.assetId === id)?.nameLocal ?? "";
  const busy = assetOrder.filter((id) => !["ready", "simple"].includes(assetStatus[id]));
  // The newest arrival that is still being worked on, otherwise whatever is next.
  const focus = busy.find((id) => assetStatus[id] === "checking") ?? busy.find((id) => engine.assets[id]) ?? busy.find((id) => assetStatus[id] !== "queued") ?? busy[0];
  const reviewed = (id: string) => mode === "drill" && Boolean(engine.assets[id]?.asset.reviewed) && !engine.assets[id]?.asset.face;
  // Once everything is drawn, only safety equipment still has something to say.
  const rows = busy.length ? assetOrder : assetOrder.filter((id) => reviewed(id) || assetStatus[id] === "simple");

  return (
    <section aria-label={S.panel.now}>
      {busy.length ? (
        <>
          {title}
          {!compact && (
            <div className={cx("mb-3 grid h-36 place-items-center overflow-hidden rounded-card", PAPER)}>
              {focus && engine.assets[focus] ? (
                <AssetCanvas key={focus} assetId={focus} story={story} tick={0} size={136} sketch />
              ) : (
                <span className="shimmer grid size-[calc(100%-16px)] place-items-center rounded-btn border-2 border-dashed border-[#b9a98c] text-[#6b5c43]">
                  <Sparkles size={28} strokeWidth={1.75} aria-hidden />
                </span>
              )}
            </div>
          )}
        </>
      ) : (
        <p className="flex items-center gap-2.5 text-body font-bold">
          <span className="grid size-6 place-items-center rounded-full bg-ok text-bg">
            <Check size={14} strokeWidth={3} aria-hidden />
          </span>
          {assetOrder.some((id) => assetStatus[id] === "simple") ? S.panel.mostReady : S.panel.allReady}
        </p>
      )}
      <ul className={cx("grid gap-1", !busy.length && rows.length > 0 && "mt-3")}>
        <AnimatePresence initial={false}>
          {rows.map((id) => {
            const status = assetStatus[id];
            const Icon = ICON[status];
            return (
              <motion.li key={id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.26 }} className="flex min-h-11 items-center gap-3">
                <span className={cx("grid size-10 shrink-0 place-items-center overflow-hidden rounded-chip", PAPER)}>
                  {engine.assets[id] ? <AssetCanvas assetId={id} story={story} tick={assetTick} size={36} /> : status === "simple" ? <SimpleShape size={36} /> : <span className="shimmer size-6 rounded-md border-2 border-dashed border-[#b9a98c]" />}
                </span>
                <span lang={story.language} className="min-w-0 flex-1 truncate text-body font-semibold">
                  {nameOf(id)}
                </span>
                {reviewed(id) && status === "ready" ? (
                  <span className="inline-flex shrink-0 items-center gap-1.5 text-meta font-semibold text-ok">
                    <ShieldCheck size={15} strokeWidth={2} aria-hidden />
                    {S.reviewed}
                  </span>
                ) : (
                  <span className={cx("inline-flex shrink-0 items-center gap-1.5 text-meta font-medium", status === "ready" ? "text-ok" : status === "simple" || status === "repairing" ? "text-warn" : "text-text-2")}>
                    {Icon ? <Icon size={14} strokeWidth={2} aria-hidden /> : <span aria-hidden className="size-3 rounded-full border-2 border-dashed border-text-3" />}
                    {S.asset[status]}
                  </span>
                )}
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
    </section>
  );
}
