"use client";
import { Plus } from "lucide-react";
import { engine } from "@/lib/state/engine";
import { askComposer } from "@/lib/state/ui";
import { S } from "@/lib/strings";
import { STUDIO } from "@/lib/routes";

/** Back to the composer with the mic in focus, from any page. */
export function newStory() {
  if (!engine.generating) askComposer({ kind: "mic" });
  if (location.pathname !== STUDIO) engine.go(STUDIO);
}

export function NewStoryCard({ onDone }: { onDone?: () => void }) {
  return (
    <button
      type="button"
      onClick={() => {
        onDone?.();
        newStory();
      }}
      className="press dotted-grid flex h-12 w-full items-center gap-3 overflow-hidden rounded-btn border border-line-strong pl-[3px] slim:border-transparent slim:bg-none"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-btn bg-primary text-primary-ink">
        <Plus size={20} strokeWidth={2.25} aria-hidden />
      </span>
      <span className="fade shrink-0 whitespace-nowrap text-body font-bold text-text">{S.nav.newStory}</span>
    </button>
  );
}
