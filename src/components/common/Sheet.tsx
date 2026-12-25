"use client";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { S } from "@/lib/strings";
import { cx } from "./Button";

/** Bottom sheet on phones; a side drawer or centred panel from tablet up. */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  side = "right",
  wide,
  container,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  side?: "right" | "center";
  wide?: boolean;
  container?: HTMLElement | null;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal container={container ?? undefined}>
        <Dialog.Overlay className="veil fixed inset-0 z-50 bg-black/55" />
        <Dialog.Content
          data-side={side}
          {...(description ? {} : { "aria-describedby": undefined })}
          className={cx(
            "sheet no-bar fixed inset-x-0 bottom-0 z-50 max-h-[88dvh] overflow-y-auto rounded-t-stage border border-line bg-surface-1 p-5 pb-[calc(20px+env(safe-area-inset-bottom))] outline-none",
            side === "right" && "md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:rounded-none md:rounded-l-stage",
            side === "right" && (wide ? "md:w-[540px]" : "md:w-[372px]"),
            side === "center" && "md:inset-0 md:m-auto md:h-fit md:max-h-[88dvh] md:w-[min(900px,92vw)] md:rounded-stage md:p-7",
          )}
        >
          <header className="mb-5 flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="text-h2 font-semibold">{title}</Dialog.Title>
              {description && <Dialog.Description className="mt-1 text-body text-text-2">{description}</Dialog.Description>}
            </div>
            <Dialog.Close className="press -mr-2 -mt-1 inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-btn px-3 text-body text-text-2 hover:text-text">
              <X size={20} strokeWidth={1.75} aria-hidden />
              {S.close}
            </Dialog.Close>
          </header>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
