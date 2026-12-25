"use client";
import { Mic, PenLine, Play, Volume2, type LucideIcon } from "lucide-react";
import type { Quota } from "@/lib/contracts";
import { useApp } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { Card } from "../common/Card";
import { cx } from "../common/Button";
import { Skeleton } from "../common/Skeleton";

export function QuotaMeter({ quota }: { quota: Quota }) {
  return (
    <div className="flex gap-1.5" role="img" aria-label={S.quota.left(quota.left, quota.total)}>
      {Array.from({ length: quota.total }, (_, i) => (
        <span key={i} className={cx("h-1.5 flex-1 rounded-full", i < quota.left ? "bg-accent" : "bg-line-strong")} />
      ))}
    </div>
  );
}

export function TodayCard() {
  const { status } = useApp();
  return (
    <Card title={S.quota.title} id="today">
      {status ? (
        <>
          <p className="mb-3 text-h2 font-semibold">{status.quota.left ? S.quota.left(status.quota.left, status.quota.total) : S.quota.usedUp}</p>
          <QuotaMeter quota={status.quota} />
        </>
      ) : (
        <>
          <Skeleton className="mb-3 h-7 w-44 rounded-chip" />
          <Skeleton className="h-1.5 rounded-full" />
        </>
      )}
      <p className="mt-3 text-meta text-text-2">{S.quota.free}</p>
    </Card>
  );
}

const ICONS: LucideIcon[] = [Mic, PenLine, Play, Volume2];

export function MadeCard() {
  return (
    <Card title={S.made.title} id="made">
      <ol className="grid">
        {S.made.steps.map(([name, text], i) => {
          const Icon = ICONS[i];
          return (
            <li key={name} className="relative flex gap-3 pb-5 last:pb-0">
              {i < 3 && (
                <span aria-hidden className="absolute bottom-0 left-[19px] top-10 w-0.5 bg-line">
                  <span className="light-step absolute inset-0 bg-accent" style={{ animationDelay: `${i * 2 - 7}s` }} />
                </span>
              )}
              <span className="relative grid size-10 shrink-0 place-items-center rounded-full border border-line bg-surface-2 text-text-2">
                <span aria-hidden className="light-step absolute -inset-px rounded-full border-2 border-accent" style={{ animationDelay: `${i * 2 - 8}s` }} />
                <Icon size={18} strokeWidth={1.75} aria-hidden />
              </span>
              <span className="pt-0.5">
                <span className="block text-body font-semibold">{name}</span>
                <span className="block text-meta text-text-2">{text}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
