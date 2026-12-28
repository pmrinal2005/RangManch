"use client";
import * as Radix from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { S } from "@/lib/strings";
import { cx } from "./Button";
import { useLayerRoot } from "./Tooltip";

/** Bottom sheet on phones. From tablet up: a side drawer, or a centred panel. */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  side = "right",
  width,
  footer,
  children,
  keepOpen,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  side?: "right" | "center";
  /** Tailwind width class from tablet up. */
  width?: string;
  footer?: ReactNode;
  children: ReactNode;
  /** A stray tap outside must not throw away work in progress. */
  keepOpen?: boolean;
}) {
  const container = useLayerRoot();
  return (
    <Radix.Root open={open} onOpenChange={onOpenChange}>
      <Radix.Portal container={container}>
        <Radix.Overlay className="veil fixed inset-0 z-50 bg-black/60" />
        <Radix.Content
          data-side={side}
          onInteractOutside={keepOpen ? (e) => e.preventDefault() : undefined}
          {...(description ? {} : { "aria-describedby": undefined })}
          className={cx(
            "sheet fixed inset-x-0 bottom-0 z-50 flex max-h-[88dvh] flex-col rounded-t-stage border border-line bg-overlay text-text shadow-float outline-none",
            side === "right" && cx("md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:rounded-none md:rounded-l-stage", width ?? "md:w-[360px]"),
            side === "center" && cx("md:inset-0 md:m-auto md:h-fit md:max-h-[88dvh] md:rounded-stage", width ?? "md:w-[min(560px,92vw)]"),
          )}
        >
          <header className="flex shrink-0 items-start justify-between gap-4 px-5 pt-4 md:px-6 md:pt-5">
            <div className="pt-1.5">
              <Radix.Title className="text-[20px] font-bold leading-7">{title}</Radix.Title>
              {description && <Radix.Description className="mt-0.5 text-body text-text-2">{description}</Radix.Description>}
            </div>
            <Radix.Close aria-label={S.close} title={S.close} className="press -mr-2 grid size-11 shrink-0 place-items-center rounded-btn text-text-2 hover:bg-surface-2 hover:text-text">
              <X size={20} strokeWidth={1.75} aria-hidden />
            </Radix.Close>
          </header>
          {/* Focusable, so the arrow keys can scroll a long dialog. */}
          <div tabIndex={0} className="min-h-0 flex-1 overflow-y-auto -outline-offset-4 px-5 pb-[calc(20px+env(safe-area-inset-bottom))] pt-4 md:px-6 md:pb-6">{children}</div>
          {footer && <footer className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-line px-5 py-3 pb-[calc(12px+env(safe-area-inset-bottom))] md:px-6">{footer}</footer>}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
