"use client";
import * as Popover from "@radix-ui/react-popover";
import { AudioLines, Check } from "lucide-react";
import { useState, type ReactElement } from "react";
import { LANG_CODES } from "@/lib/contracts";
import { usePhone } from "@/lib/hooks/useMedia";
import { engine, useApp } from "@/lib/state/engine";
import { LANGUAGE_NAMES, S } from "@/lib/strings";
import { openLayer } from "@/lib/studio";
import { cx } from "./Button";
import { Sheet } from "./Sheet";
import { useLayerRoot } from "./Tooltip";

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
            className={cx("press flex min-h-12 items-center justify-between gap-2 rounded-btn border bg-surface-2 px-3 py-1.5 text-left disabled:opacity-50", on ? "border-focus" : "border-line hover:border-line-strong")}
          >
            <span lang={code} className="text-[16px] font-semibold text-text">
              {LANGUAGE_NAMES[code].native}
            </span>
            {on && <Check size={18} strokeWidth={2} aria-hidden className="shrink-0 text-focus" />}
          </button>
        );
      })}
    </div>
  );
}

function OwnVoice({ onPick }: { onPick: () => void }) {
  return (
    <button
      type="button"
      onClick={() => {
        onPick();
        openLayer("voices");
      }}
      className="press mt-3 flex min-h-11 w-full items-center gap-2 rounded-btn border border-line bg-surface-2 px-3 text-left text-meta font-semibold text-text hover:border-line-strong"
    >
      <AudioLines size={16} aria-hidden /> Hear this in your own voice
    </button>
  );
}

/** Popover on larger screens, sheet on phones. The trigger is whatever you pass in. */
export function LanguagePicker({ children }: { children: ReactElement }) {
  const [open, setOpen] = useState(false);
  const phone = usePhone();
  const container = useLayerRoot();
  if (phone) {
    return (
      <>
        <span className="contents" onClick={() => engine.canSwitch && setOpen(true)}>
          {children}
        </span>
        <Sheet open={open} onOpenChange={setOpen} title={S.language.title} description={S.language.hint}>
          <Grid onPick={() => setOpen(false)} />
          <OwnVoice onPick={() => setOpen(false)} />
        </Sheet>
      </>
    );
  }
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>{children}</Popover.Trigger>
      <Popover.Portal container={container}>
        <Popover.Content
          sideOffset={10}
          collisionPadding={16}
          aria-label={S.language.title}
          className="pop no-bar z-[60] max-h-[var(--radix-popover-content-available-height)] w-[320px] overflow-y-auto rounded-card border border-line-strong bg-overlay p-4 text-text shadow-float outline-none"
        >
          <p className="mb-3 text-meta text-text-2">{S.language.hint}</p>
          <Grid onPick={() => setOpen(false)} />
          <OwnVoice onPick={() => setOpen(false)} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
