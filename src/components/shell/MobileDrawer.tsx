"use client";
import * as Radix from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useRef } from "react";
import { S } from "@/lib/strings";
import { BrandMark } from "./BrandMark";
import { SidebarContent } from "./Sidebar";

/** The sidebar on phones. Closes on scrim, Escape, navigation or a swipe to the left. */
export function MobileDrawer({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const from = useRef<{ x: number; y: number } | null>(null);
  const close = () => onOpenChange(false);
  return (
    <Radix.Root open={open} onOpenChange={onOpenChange}>
      <Radix.Portal>
        <Radix.Overlay className="veil fixed inset-0 z-50 bg-black/60 md:hidden" />
        <Radix.Content
          aria-describedby={undefined}
          onTouchStart={(e) => (from.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
          onTouchEnd={(e) => {
            const start = from.current;
            from.current = null;
            if (!start) return;
            const dx = e.changedTouches[0].clientX - start.x;
            const dy = e.changedTouches[0].clientY - start.y;
            if (dx < -56 && Math.abs(dx) > Math.abs(dy) * 1.4) close();
          }}
          className="drawer fixed inset-y-0 left-0 z-50 w-[280px] border-r border-line bg-sidebar pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] text-text outline-none md:hidden"
        >
          <SidebarContent
            drawer
            onDone={close}
            header={
              <div className="flex h-16 shrink-0 items-center justify-between pl-5 pr-3">
                <Radix.Title className="flex items-center gap-2.5 text-[18px] font-extrabold">
                  <BrandMark />
                  {S.brand}
                </Radix.Title>
                <Radix.Close aria-label={S.close} title={S.close} className="press grid size-11 place-items-center rounded-btn text-text-2 hover:text-text">
                  <X size={20} strokeWidth={1.75} aria-hidden />
                </Radix.Close>
              </div>
            }
          />
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
