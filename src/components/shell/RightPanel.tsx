"use client";
import { useApp } from "@/lib/state/engine";
import { TodayCard, MadeCard } from "../home/TodayCard";
import { CastRow } from "../stage/CastRow";
import { DrawingQueue } from "../stage/DrawingQueue";
import { StoryInfo } from "../stage/StoryInfo";

/** The same content sits in a column, a drawer or a bottom sheet. */
export function RightPanelContent() {
  const { view } = useApp();
  if (view === "stage") {
    return (
      <div className="grid grid-cols-1 gap-4">
        <DrawingQueue />
        <CastRow />
        <StoryInfo />
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 gap-4">
      <TodayCard />
      <MadeCard />
    </div>
  );
}
