"use client";
import { useHasApiKey } from "@/lib/hooks/useHasApiKey";
import { CircleHelp, Clapperboard, Home, Info, MessageSquare, PanelLeftClose, PanelLeftOpen, Settings, ShieldCheck, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { engine, useApp } from "@/lib/state/engine";
import { sidebar, useSection, useSide } from "@/lib/state/ui";
import { LINKS, S } from "@/lib/strings";
import { cx } from "../common/Button";
import { Tip } from "../common/Tooltip";
import { AppLink } from "./AppLink";
import { BrandMark } from "./BrandMark";
import { NewStoryCard } from "./NewStoryCard";
import { RecentList } from "./RecentList";

const ROW = "press relative flex h-11 w-full min-w-0 items-center gap-3 overflow-hidden rounded-btn pl-[13px] pr-3 text-left text-body font-semibold";
const LIST = "grid grid-cols-[minmax(0,1fr)] gap-0.5";

function Inner({ icon: Icon, label, active, pill, isNew }: { icon: LucideIcon; label: string; active?: boolean; pill: string; isNew?: boolean }) {
  return (
    <>
      {active && <motion.span layoutId={pill} transition={{ duration: 0.26, ease: [0.2, 0.8, 0.2, 1] }} aria-hidden className="absolute inset-0 rounded-btn bg-surface-2" />}
      <Icon size={18} strokeWidth={1.75} aria-hidden className="relative shrink-0" />
      <span className="fade relative min-w-0 flex-1 whitespace-nowrap">{label}</span>
      {isNew && (
        <>
          <span className="fade relative rounded-chip bg-highlight px-1.5 text-[11px] font-extrabold leading-5 text-highlight-ink slim:hidden">{S.new}</span>
          <span aria-hidden className="absolute right-2 top-2 hidden size-2 rounded-full bg-highlight slim:block" />
        </>
      )}
    </>
  );
}

function Quota({ slim }: { slim: boolean }) {
  const { remaining, perDay, sampleServer } = useApp();
  const ownKey = useHasApiKey() && !sampleServer;
  const left = ownKey ? perDay : (remaining ?? 0);
  const text = ownKey ? S.quota.own : remaining === null ? S.quota.checking : S.quota.left(remaining, perDay);
  if (slim) {
    const turn = 2 * Math.PI * 15;
    return (
      <Tip label={text} side="right">
        <span tabIndex={0} role="img" aria-label={text} className="relative grid size-11 place-items-center rounded-btn">
          <svg viewBox="0 0 36 36" className="size-9 -rotate-90" aria-hidden>
            <circle cx="18" cy="18" r="15" fill="none" stroke="var(--line-strong)" strokeWidth="3" />
            <circle cx="18" cy="18" r="15" fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(turn * left) / perDay} ${turn}`} opacity={left ? 1 : 0} />
          </svg>
          <span aria-hidden className="absolute text-meta font-bold">
            {ownKey ? "∞" : (remaining ?? "–")}
          </span>
        </span>
      </Tip>
    );
  }
  return (
    <div className="fade min-w-0 flex-1 pl-[13px]">
      <p className="whitespace-nowrap text-meta font-semibold text-text-2">{text}</p>
      <span aria-hidden className="mt-1.5 flex gap-1.5">
        {Array.from({ length: perDay }, (_, i) => (
          <span key={i} className={cx("h-1.5 w-7 rounded-full", i < left ? "bg-accent" : "bg-line-strong")} />
        ))}
      </span>
    </div>
  );
}

/** Shared by the desktop sidebar and the phone drawer. */
export function SidebarContent({ drawer, onDone, header }: { drawer?: boolean; onDone?: () => void; header?: ReactNode }) {
  const side = useSide();
  const path = usePathname();
  const section = useSection();
  const slim = !drawer && side === "collapsed";
  const pill = drawer ? "pill-drawer" : "pill-side";
  const active = path === "/" ? (section === "showcases" ? "showcases" : "home") : path.startsWith("/showcase") ? "showcases" : path.startsWith("/drill") ? "drill" : null;

  const links = [
    { id: "home", href: "/", label: S.nav.home, icon: Home, isNew: false },
    { id: "showcases", href: "/#showcases", label: S.nav.showcases, icon: Clapperboard, isNew: false },
    { id: "drill", href: "/drill", label: S.nav.drill, icon: ShieldCheck, isNew: true },
  ];
  const dialogs = [
    { id: "how", label: S.nav.how, icon: Info },
    { id: "help", label: S.nav.help, icon: CircleHelp },
  ] as const;

  return (
    <nav aria-label={S.nav.main} className="flex h-full flex-col overflow-hidden">
      {header ?? (
        <div className="relative h-16 shrink-0 slim:h-[112px]">
          <AppLink href="/" aria-label={`${S.brand}: ${S.nav.home}`} className="absolute left-3 top-2.5 flex h-11 items-center gap-2.5 rounded-btn pl-2 pr-2">
            <BrandMark />
            <span className="fade text-[18px] font-extrabold tracking-[-0.01em] slim:hidden">{S.brand}</span>
          </AppLink>
          <Tip label={`${slim ? S.nav.expand : S.nav.collapse} (Ctrl+B)`} side="right">
            <button
              type="button"
              aria-expanded={!slim}
              aria-label={slim ? S.nav.expand : S.nav.collapse}
              onClick={sidebar.toggle}
              className="press absolute right-3 top-2.5 grid size-11 place-items-center rounded-btn text-text-2 hover:bg-surface-2 hover:text-text slim:top-[62px]"
            >
              {slim ? <PanelLeftOpen size={18} strokeWidth={1.75} aria-hidden /> : <PanelLeftClose size={18} strokeWidth={1.75} aria-hidden />}
            </button>
          </Tip>
        </div>
      )}
      <div className="shrink-0 px-3 pb-3">
        <NewStoryCard slim={slim} onDone={onDone} />
      </div>
      <div className="no-bar min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3">
        <ul className={LIST}>
          {links.map((l) => (
            <li key={l.id}>
              <Tip label={l.isNew ? `${l.label} (${S.new.toLowerCase()})` : l.label} side="right" off={!slim}>
                <AppLink
                  href={l.href}
                  onClick={() => {
                    onDone?.();
                    if (l.id === "home" && path === "/") window.scrollTo({ top: 0, behavior: engine.reduced ? "auto" : "smooth" });
                  }}
                  aria-current={active === l.id ? "page" : undefined}
                  className={cx(ROW, active === l.id ? "text-text" : "text-text-2 hover:text-text")}
                >
                  <Inner icon={l.icon} label={l.label} active={active === l.id} pill={pill} isNew={l.isNew} />
                </AppLink>
              </Tip>
            </li>
          ))}
        </ul>
        <hr className="my-3 border-line" />
        <ul className={LIST}>
          {dialogs.map((d) => (
            <li key={d.id}>
              <Tip label={d.label} side="right" off={!slim}>
                <button
                  type="button"
                  onClick={() => {
                    onDone?.();
                    engine.openDialog(d.id);
                  }}
                  className={cx(ROW, "text-text-2 hover:text-text")}
                >
                  <Inner icon={d.icon} label={d.label} pill={pill} />
                </button>
              </Tip>
            </li>
          ))}
          <li>
            <Tip label={S.nav.feedback} side="right" off={!slim}>
              <a href={LINKS.feedback} target="_blank" rel="noreferrer" onClick={onDone} className={cx(ROW, "text-text-2 hover:text-text")}>
                <Inner icon={MessageSquare} label={S.nav.feedback} pill={pill} />
              </a>
            </Tip>
          </li>
        </ul>
        <hr className="my-3 border-line" />
        <RecentList slim={slim} onDone={onDone} />
      </div>
      <div className={cx("flex shrink-0 items-center gap-2 border-t border-line px-3 py-3", slim && "flex-col")}>
        <Quota slim={slim} />
        <Tip label={S.nav.settings} side={slim ? "right" : "top"}>
          <button
            type="button"
            aria-label={S.nav.settings}
            onClick={() => {
              onDone?.();
              engine.openDialog("settings");
            }}
            className="press grid size-11 shrink-0 place-items-center rounded-btn text-text-2 hover:bg-surface-2 hover:text-text"
          >
            <Settings size={18} strokeWidth={1.75} aria-hidden />
          </button>
        </Tip>
      </div>
    </nav>
  );
}

/** 232px open, 68px closed. Below 768px the drawer takes over. */
export function Sidebar() {
  return (
    <motion.aside layoutRoot className="side sticky top-0 z-30 h-dvh shrink-0 overflow-hidden border-r border-line bg-sidebar max-md:hidden">
      <SidebarContent />
    </motion.aside>
  );
}
