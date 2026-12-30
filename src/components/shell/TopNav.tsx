"use client";
import { Clapperboard, Menu, WifiOff } from "lucide-react";
import { motion } from "motion/react";
import { createContext, useContext, useEffect } from "react";
import { engine, useApp } from "@/lib/state/engine";
import { setSection, useSection, type Section } from "@/lib/state/ui";
import { S } from "@/lib/strings";
import { cx, IconButton } from "../common/Button";
import { AppLink } from "./AppLink";
import { BrandMark } from "./BrandMark";
import { KeyPill } from "./KeyPill";
import { ThemeToggle } from "./ThemeToggle";
import { STUDIO } from "@/lib/routes";

export const MenuContext = createContext<() => void>(() => undefined);

export function MenuButton({ className }: { className?: string }) {
  const open = useContext(MenuContext);
  return (
    <IconButton label={S.nav.menu} side="bottom" onClick={open} className={cx("md:hidden", className)}>
      <Menu size={20} strokeWidth={1.75} aria-hidden />
    </IconButton>
  );
}

/** Says why some things are switched off, and nothing at all when all is well. */
export function StatePill({ compact }: { compact?: boolean }) {
  const { online, exhausted } = useApp();
  if (online && !exhausted) return null;
  const Icon = online ? Clapperboard : WifiOff;
  const text = online ? S.status.showcaseMode : S.status.offline;
  return (
    <span role="status" className="inline-flex h-8 items-center gap-2 rounded-full border border-line-strong bg-surface-1 px-3 text-meta font-semibold text-text">
      <Icon size={16} strokeWidth={1.75} aria-hidden className={online ? "text-accent" : "text-warn"} />
      <span className={cx(compact && "max-[420px]:sr-only")}>{text}</span>
    </span>
  );
}

const ITEMS: [Section, string][] = [
  ["home", S.nav.home],
  ["showcases", S.nav.showcases],
  ["how", S.nav.play],
  ["drill", S.nav.drill],
];

/** Home only. The pill follows the scroll, and a click scrolls to the section. */
export function TopNav() {
  const now = useSection();

  useEffect(() => {
    // Whichever section crosses a thin band in the upper third is the current one.
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setSection(e.target.id as Section);
      },
      { rootMargin: "-34% 0px -65% 0px" },
    );
    for (const [id] of ITEMS) {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    }
    // The last section may be too short to reach the band, so the page end counts as well.
    const end = document.getElementById("page-end");
    const tail = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && window.scrollY > 200) setSection("drill");
    });
    if (end) tail.observe(end);
    return () => {
      io.disconnect();
      tail.disconnect();
      setSection("home");
    };
  }, []);

  const jump = (id: Section) => {
    const behavior = engine.reduced ? "auto" : "smooth";
    if (id === "home") window.scrollTo({ top: 0, behavior });
    else document.getElementById(id)?.scrollIntoView({ behavior, block: "start" });
    window.history.replaceState(null, "", id === "home" ? STUDIO : `${STUDIO}#${id}`);
  };

  return (
    <motion.header layoutRoot className="sticky top-0 z-20 border-b border-line bg-bg/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
      <div className="grid h-[52px] grid-cols-[1fr_auto_1fr] items-center px-2 md:px-6">
        <MenuButton />
        <span className="max-md:hidden" />
        <AppLink href={STUDIO} className="flex h-11 items-center gap-2 text-[17px] font-extrabold md:hidden">
          <BrandMark size={24} />
          {S.brand}
        </AppLink>
        <SectionNav now={now} jump={jump} className="max-md:hidden" pill="top-pill" />
        <span className="nav-tools flex items-center gap-2 justify-self-end">
          <StatePill compact />
          <ThemeToggle />
          <KeyPill />
        </span>
      </div>
      <SectionNav now={now} jump={jump} className="no-bar -mt-1 overflow-x-auto px-3 pb-0.5 md:hidden" pill="top-pill-phone" />
    </motion.header>
  );
}

function SectionNav({ now, jump, className, pill }: { now: Section; jump: (id: Section) => void; className: string; pill: string }) {
  return (
    <nav aria-label={S.nav.sections} className={className}>
      <ul className="flex w-max gap-1">
        {ITEMS.map(([id, label]) => (
          <li key={id}>
            <a
              href={id === "home" ? STUDIO : `#${id}`}
              onClick={(e) => {
                e.preventDefault();
                jump(id);
              }}
              aria-current={now === id ? "true" : undefined}
              className={cx("press relative flex h-11 items-center rounded-full px-3.5 text-meta font-semibold whitespace-nowrap md:text-body", now === id ? "text-text" : "text-text-2 hover:text-text")}
            >
              {now === id && <motion.span layoutId={pill} transition={{ duration: 0.26, ease: [0.2, 0.8, 0.2, 1] }} aria-hidden className="absolute inset-x-0 inset-y-1 rounded-full bg-surface-2" />}
              <span className="relative">{label}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
