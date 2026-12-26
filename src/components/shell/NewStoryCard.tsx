"use client";
import { Plus } from "lucide-react";
import { engine } from "@/lib/state/engine";
import { askComposer } from "@/lib/state/ui";
import { S } from "@/lib/strings";
import { Tip } from "../common/Tooltip";

/** Back to the composer with the mic in focus, from any page. */
export function newStory() {
  if (!engine.generating) askComposer({ kind: "mic" });
  if (location.pathname !== "/") engine.go("/");
}

export function NewStoryCard({ slim, onDone }: { slim: boolean; onDone?: () => void }) {
  return (
    <Tip label={S.nav.newStory} side="right" off={!slim}>
      <button
        type="button"
        onClick={() => {
          onDone?.();
          newStory();
        }}
        className="press dotted-grid flex h-14 w-full items-center overflow-hidden rounded-card border border-line-strong slim:border-transparent slim:bg-none"
      >
        <span className="ml-[9px] grid size-9 shrink-0 place-items-center rounded-btn bg-primary text-primary-ink slim:ml-[3px]">
          <Plus size={20} strokeWidth={2.25} aria-hidden />
        </span>
        <span className="fade ml-3 whitespace-nowrap text-body font-bold text-text">{S.nav.newStory}</span>
      </button>
    </Tip>
  );
}
