"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { engine } from "@/lib/state/engine";
import { askComposer, usePreviewTurn } from "@/lib/state/ui";
import { S } from "@/lib/strings";
import { cx, IconButton } from "../common/Button";
import { Tag } from "../common/Chip";
import { AppLink } from "../shell/AppLink";
import { AssetArt } from "./Art";

const TILE = "lift group relative flex h-full w-full items-center gap-4 overflow-hidden rounded-card border border-line bg-surface-1 pr-4 text-left";

function Words({ title, text, big, isNew }: { title: string; text: string; big?: boolean; isNew?: boolean }) {
  return (
    <span className="min-w-0 flex-1">
      <span className={cx("flex flex-wrap items-center gap-x-2 gap-y-1 font-bold", big ? "text-[20px] leading-6" : "text-body")}>
        {title}
        {isNew && <Tag tone="highlight" className="!min-h-5 !px-1.5 !text-[11px]">{S.new}</Tag>}
      </span>
      <span className={cx("mt-0.5 line-clamp-2 block text-text-2", big ? "text-body" : "text-meta")}>{text}</span>
    </span>
  );
}
const Thumb = ({ children, className }: { children: ReactNode; className: string }) => (
  <span aria-hidden className={cx("relative grid h-full shrink-0 place-items-center overflow-hidden", className)}>
    {children}
  </span>
);

/** "How to play" at a glance. One tall tile and four short ones, in a snapping row. */
export function TileRow() {
  const row = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState({ start: true, end: true });
  const [near, setNear] = useState(false);
  const live = usePreviewTurn("tile-speak", near);

  const look = useCallback(() => {
    const el = row.current;
    if (el) setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8 });
  }, []);
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const watch = new ResizeObserver(look);
    watch.observe(el);
    return () => watch.disconnect();
  }, [look]);
  const by = (dir: 1 | -1) => row.current?.scrollBy({ left: dir * row.current.clientWidth * 0.7, behavior: engine.reduced ? "auto" : "smooth" });

  return (
    <>
      <header className="mb-4 flex min-h-11 items-center justify-between gap-4">
        <h2 className="text-section font-extrabold tracking-[-0.01em]">{S.tiles.title}</h2>
        {!(edge.start && edge.end) && (
          <span className="flex gap-1">
            <IconButton label={S.tiles.prev} disabled={edge.start} onClick={() => by(-1)} className="border border-line">
              <ChevronLeft size={20} strokeWidth={1.75} aria-hidden />
            </IconButton>
            <IconButton label={S.tiles.next} disabled={edge.end} onClick={() => by(1)} className="border border-line">
              <ChevronRight size={20} strokeWidth={1.75} aria-hidden />
            </IconButton>
          </span>
        )}
      </header>
      <ul
        ref={row}
        onScroll={look}
        className="no-bar -mx-4 grid snap-x snap-mandatory scroll-px-4 auto-cols-[minmax(272px,1fr)] grid-flow-col grid-rows-[96px_96px] gap-3.5 overflow-x-auto px-4 py-1 md:-mx-6 md:scroll-px-6 md:px-6"
      >
        <li className="row-span-2 snap-start">
          <button
            type="button"
            onClick={() => askComposer({ kind: "mic" })}
            onPointerEnter={(e) => e.pointerType === "mouse" && setNear(true)}
            onPointerLeave={() => setNear(false)}
            className={cx(TILE, "!items-end !pb-4 !pl-5")}
          >
            <span aria-hidden className="absolute inset-0 bg-[radial-gradient(120%_90%_at_80%_10%,#ffe3bd,#f2a03d_70%)] opacity-95" />
            <AssetArt slug="peacock-mechanic" asset="peacock" sketchedTo={760} live={live} className="absolute -top-1 right-2 size-[150px]" />
            <span className="relative text-[#2a1b3d] [&_*]:!text-[#2a1b3d]">
              <Words title={S.tiles.speak[0]} text={S.tiles.speak[1]} big />
            </span>
          </button>
        </li>
        <li className="snap-start">
          <AppLink href="/showcase/kite-and-crow" prefetch onClick={() => engine.setLaunch(null)} className={TILE}>
            <Thumb className="w-24 bg-[#bfe3f2]">
              <AssetArt slug="kite-and-crow" asset="crow" className="absolute -bottom-1 left-1 size-[74px]" />
              <span className="absolute right-1.5 top-1.5 grid size-7 place-items-center rounded-full rounded-bl-none border-[2.5px] border-[#2b2a3a] bg-[#fffdf5] text-[16px] font-extrabold text-[#2b2a3a]">?</span>
            </Thumb>
            <Words title={S.tiles.answer[0]} text={S.tiles.answer[1]} />
          </AppLink>
        </li>
        <li className="snap-start">
          <AppLink href="/drill" prefetch className={TILE}>
            <Thumb className="w-24 bg-[#dde5ec]">
              <AssetArt slug="spill-in-bay-four" asset="goggles" className="size-[78px]" />
            </Thumb>
            <Words title={S.tiles.drill[0]} text={S.tiles.drill[1]} isNew />
          </AppLink>
        </li>
        <li className="snap-start">
          <AppLink href="/showcase/umbrella-elephant" prefetch onClick={() => engine.setLaunch(null)} className={TILE}>
            <Thumb className="w-24 bg-[#5b3fd6] text-white">
              <span lang="ta" className="absolute left-3 top-2 text-[28px] font-extrabold !leading-none">
                அ
              </span>
              <span lang="hi" className="absolute right-3 top-5 text-[26px] font-bold !leading-none text-[#ddf34a]">
                अ
              </span>
              <span lang="bn" className="absolute bottom-2.5 left-5 text-[25px] font-bold !leading-none text-[#ffc27d]">
                অ
              </span>
              <span className="absolute bottom-2 right-4 text-[24px] font-extrabold leading-none">A</span>
            </Thumb>
            <Words title={S.tiles.language[0]} text={S.tiles.language[1]} />
          </AppLink>
        </li>
        <li className="snap-start">
          <button type="button" onClick={() => engine.openDialog("how")} className={TILE}>
            <Thumb className="w-24 bg-[#ddf34a]">
              <svg viewBox="0 0 96 96" className="size-full" fill="none" stroke="#14160A" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M30 26h20q14 0 14 14t-14 14h-8q-14 0-14 12t14 6h22" strokeDasharray="1 8" />
                <circle cx="24" cy="26" r="10" fill="#FFFFFF" />
                <path d="M24 22v5m-4 0q4 5 8 0" strokeWidth="2.8" />
                <path d="M62 46l12-12 6 6-12 12-8 2Z" fill="#FF8A3D" />
                <path d="M66 64l14 8-14 8Z" fill="#9B82FF" />
              </svg>
            </Thumb>
            <Words title={S.tiles.how[0]} text={S.tiles.how[1]} />
          </button>
        </li>
      </ul>
    </>
  );
}
