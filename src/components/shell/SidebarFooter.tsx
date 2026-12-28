"use client";
import * as Popover from "@radix-ui/react-popover";
import { ChevronUp, CircleHelp, Info, MessageSquare, Settings, AudioLines } from "lucide-react";
import { useRef, useState } from "react";
import { useHasApiKey } from "@/lib/hooks/useHasApiKey";
import { engine, useApp } from "@/lib/state/engine";
import { LINKS, S } from "@/lib/strings";
import { openLayer } from "@/lib/studio";
import { cx } from "../common/Button";

const ITEM = "press flex h-11 w-full items-center gap-3 rounded-btn px-3 text-left text-body font-semibold text-text-2 hover:bg-surface-2 hover:text-text";

/** Usage status, the settings gear and the menu with the support links. */
export function SidebarFooter({ onDone, onMenu, onDialog }: { onDone?: () => void; onMenu?: (open: boolean) => void; onDialog?: () => void }) {
  const { remaining, perDay, sampleServer } = useApp();
  // The same source as the "My key: on" pill, so the two never disagree.
  const ownKey = useHasApiKey() && !sampleServer;
  const left = ownKey ? perDay : (remaining ?? 0);
  const text = ownKey ? S.quota.own : remaining === null ? S.quota.checking : S.quota.left(remaining, perDay);
  const turn = 2 * Math.PI * 16;

  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const toDialog = useRef(false);
  const change = (next: boolean) => {
    if (next) toDialog.current = false;
    setOpen(next);
    onMenu?.(next);
  };
  const show = (id: "how" | "help" | "settings") => {
    onDialog?.();
    onDone?.();
    engine.openDialog(id);
  };
  const fromMenu = (id: "how" | "help" | "settings") => {
    // The dialog hands focus back to whatever had it, and the menu item will be gone.
    toDialog.current = true;
    trigger.current?.focus();
    change(false);
    show(id);
  };

  return (
    <div className="relative shrink-0 border-t border-line px-[9px] py-2">
      <Popover.Root open={open} onOpenChange={change}>
        <Popover.Trigger asChild>
          <button ref={trigger} type="button" aria-label={`${S.nav.more}. ${text}`} className="press flex h-12 w-full items-center gap-2.5 overflow-hidden rounded-btn pl-1 text-left hover:bg-surface-2">
            <span aria-hidden className="relative grid size-9 shrink-0 place-items-center rounded-full bg-surface-2">
              <svg viewBox="0 0 36 36" className="absolute inset-0 size-9 -rotate-90">
                <circle cx="18" cy="18" r="16" fill="none" stroke="var(--line-strong)" strokeWidth="2.5" />
                <circle cx="18" cy="18" r="16" fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={`${(turn * left) / perDay} ${turn}`} opacity={left ? 1 : 0} />
              </svg>
              <span className="text-meta font-bold text-text">{ownKey ? "∞" : (remaining ?? "–")}</span>
            </span>
            <span className="fade block w-[136px] shrink-0">
              <span className="block text-tiny font-semibold text-text-2">{text}</span>
              <span aria-hidden className="mt-1 flex gap-1.5">
                {Array.from({ length: perDay }, (_, i) => (
                  <span key={i} className={cx("h-1.5 w-7 rounded-full", i < left ? "bg-accent" : "bg-line-strong")} />
                ))}
              </span>
            </span>
            <ChevronUp size={14} strokeWidth={2} aria-hidden className={cx("fade shrink-0 text-text-3 transition-transform", open && "rotate-180")} />
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            side="top"
            align="start"
            sideOffset={8}
            collisionPadding={8}
            aria-label={S.nav.more}
            onCloseAutoFocus={(e) => toDialog.current && e.preventDefault()}
            className="pop z-[70] w-56 rounded-card border border-line-strong bg-overlay p-1.5 text-text shadow-float outline-none"
          >
            <button type="button" className={ITEM} onClick={() => fromMenu("how")}>
              <Info size={18} strokeWidth={1.75} aria-hidden />
              {S.nav.how}
            </button>
            <button type="button" className={ITEM} onClick={() => fromMenu("help")}>
              <CircleHelp size={18} strokeWidth={1.75} aria-hidden />
              {S.nav.help}
            </button>
            <a
              href={LINKS.feedback}
              target="_blank"
              rel="noreferrer"
              className={ITEM}
              onClick={() => {
                change(false);
                onDone?.();
              }}
            >
              <MessageSquare size={18} strokeWidth={1.75} aria-hidden />
              {S.nav.feedback}
            </a>
            <button
              type="button"
              className={ITEM}
              onClick={() => {
                toDialog.current = true;
                change(false);
                onDialog?.();
                onDone?.();
                openLayer("voices");
              }}
            >
              <AudioLines size={18} strokeWidth={1.75} aria-hidden />
              My Voices
            </button>
            <hr className="my-1 border-line" />
            <button type="button" className={ITEM} onClick={() => fromMenu("settings")}>
              <Settings size={18} strokeWidth={1.75} aria-hidden />
              {S.nav.settings}
            </button>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <button
        type="button"
        aria-label={S.nav.settings}
        title={S.nav.settings}
        onClick={() => show("settings")}
        className="fade press absolute right-[9px] top-3 grid size-10 place-items-center rounded-btn text-text-2 hover:bg-surface-2 hover:text-text slim:pointer-events-none"
      >
        <Settings size={18} strokeWidth={1.75} aria-hidden />
      </button>
    </div>
  );
}
