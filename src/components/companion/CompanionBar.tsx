"use client";
import { Coffee, Drama } from "lucide-react";
import { overlay } from "@/lib/companion/overlay";
import { useApp } from "@/lib/state/engine";
import { Button, cx } from "../common/Button";

/** Ways behind the curtain. Shown when the story is paused or has ended. */
export function CompanionBar({ className }: { className?: string }) {
  const { story, mode, paused, phase } = useApp();
  if (!story || !(paused || phase === "done")) return null;
  return (
    <div className={cx("grid grid-flow-col auto-cols-fr gap-2", className)}>
      <Button icon={<Drama size={16} aria-hidden />} onClick={() => overlay.open({ kind: "green", who: null })}>
        Green Room
      </Button>
      {mode === "open" && (
        <Button icon={<Coffee size={16} aria-hidden />} onClick={() => overlay.open({ kind: "addaa" })}>
          Chai-Table Addaa
        </Button>
      )}
    </div>
  );
}
