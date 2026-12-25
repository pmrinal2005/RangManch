"use client";
import { ChevronLeft, Clapperboard, Info, Ticket, WifiOff } from "lucide-react";
import { engine, useApp } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { Pill } from "../common/Pill";
import { Stepper } from "../stage/Stepper";

export function TopBar({ onDetails, hasDetails }: { onDetails: () => void; hasDetails: boolean }) {
  const { view, mode, story, brief, language, online, exhausted, status, origin } = useApp();
  const onStage = view === "stage";
  const parent = origin === "showcase" ? S.nav.showcases : mode === "drill" ? S.nav.drill : S.nav.home;
  const parentView = origin === "showcase" ? "showcases" : mode === "drill" ? "drill" : "home";
  const here = view === "home" ? S.nav.home : view === "drill" ? S.nav.drill : S.nav.showcases;
  const title = story?.title ?? brief?.title ?? S.nav.newStory;

  return (
    <header className="relative z-20 shrink-0 border-b border-line pt-[env(safe-area-inset-top)]">
      <div className="flex h-14 items-center justify-between gap-3 px-4 md:h-16 md:px-6">
        <div className="flex min-w-0 flex-1 items-center">
          {onStage ? (
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center text-body">
              <button type="button" onClick={() => engine.go(parentView)} className="-ml-2 inline-flex min-h-11 shrink-0 items-center gap-1 rounded-btn px-2 text-text-2 hover:text-text">
                <ChevronLeft size={20} strokeWidth={1.75} aria-hidden />
                {parent}
              </button>
              <span className="mx-1 text-text-3 max-sm:hidden" aria-hidden>
                /
              </span>
              <span lang={story ? (language ?? undefined) : undefined} aria-current="page" title={title} className="truncate font-semibold max-sm:hidden">
                {title}
              </span>
            </nav>
          ) : (
            <p className="text-body font-semibold">
              <span className="md:hidden">{S.brand}</span>
              <span className="max-md:hidden">{here}</span>
            </p>
          )}
        </div>
        {onStage && (
          <div className="hidden shrink-0 lg:block">
            <Stepper />
          </div>
        )}
        <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
          {!online && (
            <Pill tone="warn" icon={<WifiOff size={16} strokeWidth={1.75} aria-hidden />}>
              {S.status.offline}
            </Pill>
          )}
          {online && exhausted && (
            <Pill className="max-sm:hidden" icon={<Clapperboard size={16} strokeWidth={1.75} aria-hidden />}>
              {S.status.showcaseMode}
            </Pill>
          )}
          {status && !exhausted && !onStage && (
            <Pill className="max-sm:hidden" icon={<Ticket size={16} strokeWidth={1.75} aria-hidden />}>
              <span className="sr-only">{S.quota.pillLabel}: </span>
              {S.quota.pill(status.quota.left)}
            </Pill>
          )}
          {hasDetails && (
            <button type="button" onClick={onDetails} className="press inline-flex min-h-11 items-center gap-2 rounded-btn border border-line bg-surface-2 px-3 text-body font-medium xl:hidden">
              {S.tools.details}
            </button>
          )}
          <button
            type="button"
            onClick={() => engine.openHow(true)}
            className="press inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-btn border border-line bg-surface-2 px-3 text-body font-medium"
          >
            <Info size={20} strokeWidth={1.75} aria-hidden />
            <span className="md:hidden">How</span>
            <span className="max-md:hidden">{S.nav.how}</span>
          </button>
        </div>
      </div>
      {onStage && (
        <div className="px-4 pb-2.5 lg:hidden">
          <Stepper compact />
        </div>
      )}
    </header>
  );
}
