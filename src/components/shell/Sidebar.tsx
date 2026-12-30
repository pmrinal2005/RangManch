"use client";
import { ChevronRight, Clapperboard, Home, ShieldCheck, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { engine } from "@/lib/state/engine";
import { useSection } from "@/lib/state/ui";
import { S } from "@/lib/strings";
import { cx } from "../common/Button";
import { AppLink } from "./AppLink";
import { BrandMark } from "./BrandMark";
import { NewStoryCard } from "./NewStoryCard";
import { RecentList } from "./RecentList";
import { SidebarFooter } from "./SidebarFooter";
import { useRail } from "./useRail";
import { STUDIO } from "@/lib/routes";

const ROW = "press group relative flex h-11 w-full min-w-0 items-center gap-3 overflow-hidden rounded-btn pl-3 text-left text-body font-semibold";

function Inner({ icon: Icon, label, active, pill, isNew }: { icon: LucideIcon; label: string; active: boolean; pill: string; isNew: boolean }) {
  return (
    <>
      {active && <motion.span layoutId={pill} layoutDependency={active} transition={{ duration: 0.26, ease: [0.2, 0.8, 0.2, 1] }} aria-hidden className="absolute inset-0 rounded-btn bg-surface-2" />}
      <Icon size={20} strokeWidth={active ? 2.1 : 1.75} aria-hidden className={cx("relative shrink-0 transition-colors", active ? "text-accent" : "text-text-3 group-hover:text-text")} />
      <span className="fade relative shrink-0 whitespace-nowrap">{label}</span>
      {isNew && (
        <>
          <span className="fade relative shrink-0 rounded-chip bg-highlight px-1.5 text-[11px] font-extrabold leading-5 text-highlight-ink">{S.new}</span>
          <span aria-hidden className="absolute left-7 top-2 hidden size-2 rounded-full bg-highlight ring-2 ring-surface-1 slim:block" />
        </>
      )}
    </>
  );
}

export function BrandLockup() {
  return (
    <>
      <span className="relative grid size-10 shrink-0 place-items-center rounded-btn border border-line-strong bg-surface-1">
        <BrandMark size={24} />
        {/* Touch screens have no hover, so the mark says it opens. */}
        <span aria-hidden className="absolute -bottom-1 -right-1 hidden size-4 place-items-center rounded-full border border-line-strong bg-surface-1 text-text-2 [@media(hover:none)]:slim:grid">
          <ChevronRight size={11} strokeWidth={2.5} />
        </span>
      </span>
      <span className="fade flex shrink-0 flex-col whitespace-nowrap text-left">
        <span className="text-[17px] font-extrabold leading-5 tracking-[-0.01em] text-text">{S.brand}</span>
        <span className="text-tiny font-medium text-text-3">{S.tagline}</span>
      </span>
    </>
  );
}

/** Shared by the desktop rail and the phone drawer. */
export function SidebarContent({
  drawer,
  onDone,
  header,
  onMenu,
  onDialog,
}: {
  drawer?: boolean;
  onDone?: () => void;
  header?: ReactNode;
  onMenu?: (open: boolean) => void;
  onDialog?: () => void;
}) {
  const path = usePathname();
  const section = useSection();
  const pill = drawer ? "pill-drawer" : "pill-side";
  const active = path === STUDIO ? (section === "showcases" ? "showcases" : "home") : path.startsWith("/showcase") ? "showcases" : path.startsWith("/drill") ? "drill" : null;

  const links = [
    { id: "home", href: STUDIO, label: S.nav.home, icon: Home, isNew: false },
    { id: "showcases", href: `${STUDIO}#showcases`, label: S.nav.showcases, icon: Clapperboard, isNew: false },
    { id: "drill", href: "/drill", label: S.nav.drill, icon: ShieldCheck, isNew: true },
  ];

  return (
    <nav aria-label={S.nav.main} className="flex h-full min-h-0 w-full flex-col">
      {header ?? (
        <div className="flex h-16 shrink-0 items-center px-[9px]">
          <AppLink href={STUDIO} data-brand aria-label={`${S.brand}: ${S.nav.home}`} onClick={onDone} className="flex h-11 w-full items-center gap-2.5 overflow-hidden rounded-btn pl-0.5">
            <BrandLockup />
          </AppLink>
        </div>
      )}
      <div className="shrink-0 px-[9px] pb-2">
        <NewStoryCard onDone={onDone} />
      </div>
      <div className="no-bar min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-[9px] pb-2">
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-1">
          {links.map((l) => (
            <li key={l.id}>
              <AppLink
                href={l.href}
                onClick={() => {
                  onDone?.();
                  if (l.id === "home" && path === STUDIO) window.scrollTo({ top: 0, behavior: engine.reduced ? "auto" : "smooth" });
                }}
                aria-current={active === l.id ? "page" : undefined}
                className={cx(ROW, active === l.id ? "text-text" : "text-text-2 hover:bg-surface-2/60 hover:text-text")}
              >
                <Inner icon={l.icon} label={l.label} active={active === l.id} pill={pill} isNew={l.isNew} />
              </AppLink>
            </li>
          ))}
        </ul>
        <RecentList onDone={onDone} />
      </div>
      <SidebarFooter onDone={onDone} onMenu={onMenu} onDialog={onDialog} />
    </nav>
  );
}

/**
 * A floating icon rail that opens over the page on hover, keyboard focus,
 * Ctrl+B or, on touch screens, a tap. The slot it sits in never changes width,
 * so nothing behind it moves. Below 768px the drawer takes over.
 */
export function Sidebar() {
  const rail = useRail();
  return (
    <div className="w-20 shrink-0 max-md:hidden">
      {rail.scrim && <button type="button" tabIndex={-1} aria-label={S.close} onClick={rail.close} data-state="open" className="veil fixed inset-0 z-30 cursor-default bg-black/40 max-md:hidden" />}
      <motion.aside
        layoutRoot
        {...rail.props}
        data-open={rail.open}
        className="side fixed bottom-[max(8px,env(safe-area-inset-bottom))] left-[max(8px,env(safe-area-inset-left))] top-[max(8px,env(safe-area-inset-top))] z-30 flex overflow-clip rounded-[20px] border border-line bg-surface-1 max-md:hidden"
      >
        <SidebarContent onDone={rail.close} onMenu={rail.setMenu} onDialog={rail.holdForDialog} />
      </motion.aside>
    </div>
  );
}
