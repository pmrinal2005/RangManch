"use client";
import { RectangleHorizontal } from "lucide-react";
import { useState } from "react";
import { engine, useApp } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { Dialog } from "../common/Dialog";
import { AspectPicker } from "./AspectPicker";

/** Changes the canvas of the story on stage, at any time. */
export function ScreenSwitcher() {
  const { aspect } = useApp();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`${S.canvas.title}: ${aspect}`}
        title={S.canvas.title}
        className="press flex h-11 items-center gap-2 rounded-btn px-2.5 text-body font-semibold text-text-2 hover:bg-surface-2 hover:text-text"
      >
        <RectangleHorizontal size={20} strokeWidth={1.75} aria-hidden />
        <span className="max-sm:sr-only">{aspect}</span>
      </button>
      {open && (
        <Dialog open onOpenChange={setOpen} title={S.canvas.title} description={S.canvas.hint} width="md:w-[min(680px,94vw)]">
          <AspectPicker
            value={aspect}
            onChange={(id) => {
              engine.setAspect(id);
              setOpen(false);
            }}
          />
        </Dialog>
      )}
    </>
  );
}
