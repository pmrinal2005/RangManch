"use client";
import { History } from "lucide-react";
import { usePathname } from "next/navigation";
import type { RecentMeta } from "@/lib/storage/recents";
import { useRecents } from "@/lib/storage/recents";
import { engine } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { cx } from "../common/Button";
import { Tip } from "../common/Tooltip";
import { AppLink } from "./AppLink";

/** The picture was drawn by the stage renderer when the story was saved. */
export function Thumb({ item, className }: { item: RecentMeta; className: string }) {
  return <span aria-hidden className={cx("block shrink-0 rounded-chip bg-surface-2 bg-cover bg-center", className)} style={item.thumb ? { backgroundImage: `url(${item.thumb})` } : undefined} />;
}

/** The five newest stories. Hidden quietly when this browser cannot keep any. */
export function RecentList({ slim, onDone }: { slim: boolean; onDone?: () => void }) {
  const { available, items } = useRecents();
  const path = usePathname();
  if (!available) return null;
  const openAll = () => {
    onDone?.();
    engine.openDialog("recent");
  };
  if (slim) {
    return (
      <Tip label={S.nav.recent} side="right">
        <button type="button" aria-label={S.nav.recent} onClick={openAll} className="press grid size-11 place-items-center rounded-btn text-text-2 hover:bg-surface-2 hover:text-text">
          <History size={18} strokeWidth={1.75} aria-hidden />
        </button>
      </Tip>
    );
  }
  return (
    <section aria-label={S.nav.recent} className="fade">
      <h2 className="flex h-9 items-center gap-2 pl-[13px] text-meta font-semibold text-text-3">{S.nav.recent}</h2>
      {items.length === 0 ? (
        <p className="px-[13px] pb-2 text-meta text-text-2">{S.recent.empty}</p>
      ) : (
        <>
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
            {items.slice(0, 5).map((it) => {
              const on = path === `/story/${it.id}`;
              return (
                <li key={it.id}>
                  <AppLink
                    href={`/story/${it.id}`}
                    prefetch
                    onClick={onDone}
                    aria-current={on ? "page" : undefined}
                    className={cx("press flex h-11 items-center gap-2.5 rounded-btn pl-2 pr-3 hover:bg-surface-2 hover:text-text", on ? "bg-surface-2 text-text" : "text-text-2")}
                  >
                    <Thumb item={it} className="h-7 w-[42px]" />
                    <span lang={it.language} className="min-w-0 flex-1 truncate text-meta font-medium">
                      {it.title}
                    </span>
                  </AppLink>
                </li>
              );
            })}
          </ul>
          <button type="button" onClick={openAll} className="press mt-0.5 flex h-11 w-full items-center rounded-btn px-[13px] text-meta font-semibold text-text-2 hover:bg-surface-2 hover:text-text">
            {S.recent.seeAll}
          </button>
          <p className="px-[13px] pb-2 pt-0.5 text-tiny text-text-3">{S.recent.note}</p>
        </>
      )}
    </section>
  );
}
