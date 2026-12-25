"use client";
import * as Popover from "@radix-ui/react-popover";
import { Check } from "lucide-react";
import { useState, type ReactElement } from "react";
import { LANG_CODES } from "@/lib/contracts";
import { usePhone } from "@/lib/hooks/useMedia";
import { engine, useApp } from "@/lib/state/engine";
import { LANGUAGE_NAMES, S } from "@/lib/strings";
import { cx } from "./Button";
import { Sheet } from "./Sheet";

function Grid({ onPick }: { onPick: () => void }) {
  const { language, translating } = useApp();
  return (
    <div role="group" aria-label={S.language.title} className="grid grid-cols-2 gap-2">
      {LANG_CODES.map((code) => {
        const on = code === language;
        return (
          <button
            key={code}
            type="button"
            aria-pressed={on}
            disabled={translating !== null}
            onClick={() => {
              onPick();
              void engine.setLanguage(code);
            }}
            className={cx(
              "press flex min-h-14 items-center justify-between gap-2 rounded-btn border px-3 py-1.5 text-left disabled:opacity-50",
              on ? "border-violet bg-surface-2" : "border-line bg-surface-2",
            )}
          >
            <span>
              <span lang={code} className="block text-[16px] font-semibold text-text">
                {LANGUAGE_NAMES[code].native}
              </span>
              {code !== "en" && <span className="block text-meta text-text-3">{LANGUAGE_NAMES[code].english}</span>}
            </span>
            {on && <Check size={18} strokeWidth={2} aria-hidden className="shrink-0 text-violet" />}
          </button>
        );
      })}
    </div>
  );
}

/** Popover on desktop, sheet on phones. The trigger is whatever you pass in. */
export function LanguagePicker({ children, container }: { children: ReactElement; container?: HTMLElement | null }) {
  const [open, setOpen] = useState(false);
  const phone = usePhone();
  if (phone) {
    return (
      <>
        <span className="contents" onClick={() => setOpen(true)}>
          {children}
        </span>
        <Sheet open={open} onOpenChange={setOpen} title={S.language.title} description={S.language.hint} container={container}>
          <Grid onPick={() => setOpen(false)} />
        </Sheet>
      </>
    );
  }
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>{children}</Popover.Trigger>
      <Popover.Portal container={container ?? undefined}>
        <Popover.Content sideOffset={10} collisionPadding={16} className="pop no-bar z-50 max-h-[var(--radix-popover-content-available-height)] w-[336px] overflow-y-auto rounded-card border border-line-strong bg-surface-1 p-4 shadow-stage outline-none" aria-label={S.language.title}>
          <p className="mb-3 text-meta text-text-2">{S.language.hint}</p>
          <Grid onPick={() => setOpen(false)} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
