"use client";
import { Clapperboard, Home, ShieldCheck } from "lucide-react";
import { motion } from "motion/react";
import { engine, useApp } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { cx } from "../common/Button";

const TABS = [
  ["home", S.nav.home, Home],
  ["drill", S.nav.drillShort, ShieldCheck],
  ["showcases", S.nav.showcases, Clapperboard],
] as const;

/** Phones only. Hidden while a story is on stage. */
export function BottomTabs() {
  const { view } = useApp();
  if (view === "stage") return null;
  return (
    <nav aria-label={S.nav.main} className="relative z-20 border-t border-line bg-surface-1 pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="grid grid-cols-3">
        {TABS.map(([id, label, Icon]) => (
          <li key={id}>
            <button
              type="button"
              onClick={() => engine.go(id)}
              aria-current={view === id ? "page" : undefined}
              className={cx("relative flex h-[60px] w-full flex-col items-center justify-center gap-1 text-meta font-medium", view === id ? "text-text" : "text-text-2")}
            >
              {view === id && <motion.span layoutId="tab-active" className="absolute top-0 h-[3px] w-10 rounded-full bg-accent" />}
              <Icon size={22} strokeWidth={1.75} aria-hidden />
              {label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
