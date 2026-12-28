"use client";
import { Film } from "lucide-react";
import { engine, useApp } from "@/lib/state/engine";
import { openLayer } from "@/lib/studio";
import { Button, cx } from "../common/Button";

export function ReelButton({ className }: { className?: string }) {
  const state = useApp();
  const block = engine.reelBlock(state);
  return (
    <Button className={cx("w-full !min-h-12", className)} disabled={Boolean(block)} title={block ?? undefined} icon={<Film size={18} aria-hidden />} onClick={() => openLayer("reel")}>
      Export Dubbed Story Reel
    </Button>
  );
}
