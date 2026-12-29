"use client";
import { BookOpen, Clapperboard, GitFork, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useApp } from "@/lib/state/engine";
import { isLoading } from "@/lib/state/machine";
import { Button, cx } from "../common/Button";
import { ReelButton } from "../reel/ReelButton";
import { ComicDialog } from "./ComicDialog";
import { Debrief } from "./Debrief";
import { StoryMap } from "./StoryMap";
import { Drama } from "lucide-react";
import { overlay } from "@/lib/companion/overlay";
import { CompanionBar } from "../companion/CompanionBar";

/** The post-story extras: commentary or debrief, the story map and the comic. */
export function WrapActions({ className }: { className?: string }) {
  const { mode, totalChapters, journey } = useApp();
  const [open, setOpen] = useState<"debrief" | "map" | "comic" | null>(null);
  // A short creative story has one fork, which is still worth going back to. Drills are unchanged.
  const map = (mode !== "drill" || totalChapters > 1) && Boolean(journey.forks[""]);
  const close = () => setOpen(null);
  const look = "!min-h-[52px] !flex-col !gap-0.5 !px-1 !text-tiny";
  return (
    <>
    <div className={cx("grid grid-flow-col auto-cols-fr gap-2", className)}>
      <Button className={look} icon={mode === "drill" ? <ShieldCheck size={16} aria-hidden /> : <Clapperboard size={16} aria-hidden />} onClick={() => setOpen("debrief")}>
        {mode === "drill" ? "Safety Debrief" : "Commentary"}
      </Button>
      {map && (
        <Button className={look} icon={<GitFork size={16} aria-hidden />} onClick={() => setOpen("map")}>
          Story map
        </Button>
      )}
      <Button className={look} icon={<BookOpen size={16} aria-hidden />} onClick={() => setOpen("comic")}>
        Export Comic
      </Button>
      {/* A drill keeps one row, so its single screen stays unscrolled. */}
      {mode === "drill" && (
        <Button className={look} icon={<Drama size={16} aria-hidden />} onClick={() => overlay.open({ kind: "green", who: null })}>
          Green Room
        </Button>
      )}
      {open === "debrief" && <Debrief onClose={close} onMap={map ? () => setOpen("map") : undefined} />}
      {open === "map" && <StoryMap onClose={close} />}
      {open === "comic" && <ComicDialog onClose={close} />}
    </div>
    {mode === "open" && <CompanionBar className="mt-2" />}
    </>
  );
}

/** In the side panel: available on a finished story and on any saved one. */
export function WrapCard() {
  const { phase, origin } = useApp();
  if (isLoading(phase) || phase === "home" || (phase !== "done" && origin !== "replay")) return null;
  return (
    <section aria-label="After the story" className="card p-4">
      <h3 className="mb-2 text-body font-bold">After the story</h3>
      {/* Three buttons do not fit side by side in the narrow panel, so the last takes its own row. */}
      <WrapActions className="!grid-flow-row grid-cols-2 [&>button:nth-of-type(3)]:col-span-2" />
      <ReelButton className="mt-2" />
    </section>
  );
}

/** On phones the side panel is a sheet, so a saved story shows these under the stage too. */
export function SavedStoryActions() {
  const { phase, origin } = useApp();
  if (origin !== "replay" || phase === "done" || isLoading(phase) || phase === "home") return null;
  return (
    <div className="grid w-full max-w-[480px] gap-2">
      <WrapActions />
      <ReelButton />
    </div>
  );
}
