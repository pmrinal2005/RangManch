"use client";
import * as Tooltip from "@radix-ui/react-tooltip";
import { Clapperboard, Home, Info, Mic, ShieldCheck, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { useMedia } from "@/lib/hooks/useMedia";
import { engine, useApp } from "@/lib/state/engine";
import type { View } from "@/lib/state/machine";
import { S } from "@/lib/strings";
import { cx } from "../common/Button";
import { QuotaMeter } from "../home/TodayCard";
import { BrandMark } from "./BrandMark";

function Tip({ label, on, children }: { label: string; on: boolean; children: ReactNode }) {
  if (!on) return children;
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content side="right" sideOffset={10} className="z-50 rounded-chip border border-line-strong bg-surface-2 px-3 py-2 text-meta font-medium text-text">
          {label}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export function LeftRail() {
  const { view, mode, origin, howOpen, status } = useApp();
  const slim = useMedia("(min-width: 768px) and (max-width: 1279px)");
  const active: View = view !== "stage" ? view : origin === "showcase" ? "showcases" : mode === "drill" ? "drill" : "home";

  const item = (label: string, Icon: LucideIcon, on: boolean, go: () => void) => (
    <li key={label}>
      <Tip label={label} on={slim}>
        <button
          type="button"
          onClick={go}
          aria-current={on ? "page" : undefined}
          aria-label={slim ? label : undefined}
          className={cx(
            "relative flex min-h-11 w-full items-center gap-3 rounded-btn px-3 text-body font-medium transition-colors max-xl:justify-center max-xl:px-0",
            on ? "text-text" : "text-text-2 hover:text-text",
          )}
        >
          {on && (
            <motion.span layoutId="rail-active" className="absolute inset-0 rounded-btn bg-surface-2" transition={{ type: "spring", stiffness: 320, damping: 28 }}>
              <span className="absolute bottom-2.5 left-0 top-2.5 w-[3px] rounded-full bg-accent" />
            </motion.span>
          )}
          <Icon size={20} strokeWidth={1.75} aria-hidden className="relative" />
          <span className="relative max-xl:hidden">{label}</span>
        </button>
      </Tip>
    </li>
  );
  const group = (label: string, items: ReactNode) => (
    <div>
      <h2 className="mb-1 px-3 text-meta font-medium text-text-3 max-xl:sr-only">{label}</h2>
      <ul className="grid gap-1">{items}</ul>
    </div>
  );

  return (
    <Tooltip.Provider delayDuration={200}>
      <nav aria-label={S.nav.main} className="no-bar relative z-20 hidden w-[72px] shrink-0 flex-col gap-6 overflow-y-auto border-r border-line bg-surface-1 px-3 py-5 md:flex xl:w-[232px] xl:px-4">
        <div className="flex items-center gap-3 px-1.5 max-xl:justify-center max-xl:px-0">
          <BrandMark />
          <div className="max-xl:hidden">
            <p className="text-[18px] font-bold leading-5">{S.brand}</p>
            <p className="text-meta text-text-3">{S.tagline}</p>
          </div>
        </div>
        <Tip label={S.nav.newStory} on={slim}>
          <button
            type="button"
            onClick={() => {
              engine.go("home");
              setTimeout(() => document.getElementById("mic-orb")?.focus(), 60);
            }}
            aria-label={slim ? S.nav.newStory : undefined}
            className="press flex min-h-12 w-full shrink-0 items-center justify-center gap-2 rounded-btn border border-transparent bg-accent text-body font-semibold text-accent-ink"
          >
            <Mic size={20} strokeWidth={2} aria-hidden />
            <span className="max-xl:hidden">{S.nav.newStory}</span>
          </button>
        </Tip>
        {group(
          S.nav.create,
          <>
            {item(S.nav.home, Home, active === "home", () => engine.go("home"))}
            {item(S.nav.drill, ShieldCheck, active === "drill", () => engine.go("drill"))}
          </>,
        )}
        {group(S.nav.watch, item(S.nav.showcases, Clapperboard, active === "showcases", () => engine.go("showcases")))}
        {group(S.nav.help, item(S.nav.how, Info, howOpen, () => engine.openHow(true)))}
        {status && (
          <div className="mt-auto rounded-card border border-line bg-surface-2 p-4 max-xl:hidden">
            <p className="text-meta text-text-3">{S.quota.title}</p>
            <p className="mb-3 text-body font-semibold">{S.quota.left(status.quota.left, status.quota.total)}</p>
            <QuotaMeter quota={status.quota} />
            <p className="mt-3 text-meta text-text-2">{S.quota.free}</p>
          </div>
        )}
      </nav>
    </Tooltip.Provider>
  );
}
