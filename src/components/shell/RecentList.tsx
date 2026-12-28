"use client";
import { History, Pencil } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { RenameDialog } from "../common/Rename";
import type { RecentMeta } from "@/lib/storage/recents";
import { useRecents } from "@/lib/storage/recents";
import { engine } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { cx } from "../common/Button";
import { AppLink } from "./AppLink";

/** The picture was drawn by the stage renderer when the story was saved. */
export function Thumb({ item, className }: { item: RecentMeta; className: string }) {
  return <span aria-hidden className={cx("block shrink-0 rounded-chip bg-surface-2 bg-cover bg-center", className)} style={item.thumb ? { backgroundImage: `url(${item.thumb})` } : undefined} />;
}

/**
 * The five newest stories. Hidden quietly when this browser cannot keep any.
 * Text has a fixed width, so a row is the same height with the rail open or shut.
 */
export function RecentList({ onDone }: { onDone?: () => void }) {
  const { available, items } = useRecents();
  const path = usePathname();
  const [renaming, setRenaming] = useState<RecentMeta | null>(null);
  if (!available) return null;
  return (
    <section aria-label={S.nav.recent} className="mt-1">
      <div className="relative flex h-8 items-center">
        <span aria-hidden className="absolute left-2 top-1/2 hidden h-px w-7 bg-line slim:block" />
        <h2 className="fade whitespace-nowrap pl-3 text-meta font-semibold text-text-3">{S.nav.recent}</h2>
      </div>
      {items.length === 0 ? (
        <p className="fade w-[244px] px-3 pb-1 text-meta text-text-2">{S.recent.empty}</p>
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
          {items.slice(0, 5).map((it) => {
            const on = path === `/story/${it.id}`;
            return (
              <li key={it.id} className="group relative">
                <AppLink
                  href={`/story/${it.id}`}
                  prefetch
                  onClick={onDone}
                  aria-current={on ? "page" : undefined}
                  className={cx("press flex min-h-[52px] items-center gap-2.5 overflow-hidden rounded-btn py-1 pl-1 hover:bg-surface-2 hover:text-text", on ? "bg-surface-2 text-text" : "text-text-2")}
                >
                  <Thumb item={it} className={cx("h-7 w-9", on && "ring-2 ring-accent")} />
                  <span lang={it.language} className="fade block w-[160px] shrink-0 break-words text-[13px] font-medium">
                    {it.title}
                  </span>
                </AppLink>
                <button
                  type="button"
                  onClick={() => setRenaming(it)}
                  aria-label={`${S.rename.action}: ${it.title}`}
                  title={S.rename.action}
                  className="slim:hidden absolute right-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-btn bg-surface-2 text-text-2 opacity-0 hover:text-text focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
                >
                  <Pencil size={15} strokeWidth={1.75} aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <button
        type="button"
        onClick={() => {
          onDone?.();
          engine.openDialog("recent");
        }}
        aria-label={`${S.recent.seeAll}: ${S.recent.title}`}
        className="press mt-0.5 flex h-11 w-full items-center gap-3 overflow-hidden rounded-btn pl-[13px] text-meta font-semibold text-text-2 hover:bg-surface-2 hover:text-text"
      >
        <History size={18} strokeWidth={1.75} aria-hidden className="shrink-0 text-text-3" />
        <span className="fade whitespace-nowrap">{S.recent.seeAll}</span>
      </button>
      <p className="fade w-[244px] px-3 pt-0.5 text-tiny text-text-3">{S.recent.note}</p>
      {renaming && <RenameDialog value={renaming.title} onSave={(n) => engine.renameRecord(renaming.id, n)} onClose={() => setRenaming(null)} />}
    </section>
  );
}
