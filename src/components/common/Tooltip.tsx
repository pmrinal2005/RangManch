"use client";
import * as Tooltip from "@radix-ui/react-tooltip";
import { createContext, useContext, useState, type ReactElement } from "react";

/** In full screen, only children of the full-screen element are visible. Layers mount here. */
export const LayerRoot = createContext<HTMLElement | null>(null);
export const useLayerRoot = () => useContext(LayerRoot) ?? undefined;

export function Tip({ label, side = "top", off, children }: { label: string; side?: "top" | "right" | "bottom" | "left"; off?: boolean; children: ReactElement }) {
  const container = useLayerRoot();
  const [open, setOpen] = useState(false);
  return (
    <Tooltip.Root open={open && !off} onOpenChange={setOpen}>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal container={container}>
        <Tooltip.Content side={side} sideOffset={8} collisionPadding={8} className="pop pointer-events-none z-[80] max-w-60 rounded-chip border border-line-strong bg-overlay px-2.5 py-1.5 text-meta font-medium text-text">
          {label}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
