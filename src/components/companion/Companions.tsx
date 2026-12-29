"use client";
/** Mounts whichever companion layer is open, and keeps the stage exactly where it was. */
import dynamic from "next/dynamic";
import { useEffect } from "react";
import { overlay, useOverlay } from "@/lib/companion/overlay";
import { engine, useApp } from "@/lib/state/engine";

const GreenRoom = dynamic(() => import("./GreenRoom").then((m) => m.GreenRoom), { ssr: false });
const Addaa = dynamic(() => import("./Addaa").then((m) => m.Addaa), { ssr: false });

export function Companions() {
  const open = useOverlay();
  const { story } = useApp();
  const shown = Boolean(open);
  useEffect(() => {
    if (!shown) return;
    const run = engine.run;
    const stop = engine.canPause && !engine.get().paused;
    if (stop) engine.togglePlay();
    engine.hush(true);
    return () => {
      engine.hush(false);
      if (stop && engine.run === run && engine.get().paused) engine.togglePlay();
    };
  }, [shown]);
  // A new or closed story never inherits an open layer.
  useEffect(() => {
    if (!story) overlay.close();
  }, [story]);
  if (!open || !story) return null;
  return open.kind === "green" ? <GreenRoom initial={open.who} onClose={overlay.close} /> : <Addaa onClose={overlay.close} />;
}
