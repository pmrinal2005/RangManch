"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Curtain } from "./Curtain";

const ENTER_EVENT = "rm:enter-stage";

/** Draws the curtain closed, changes page behind it, then unfolds it again. */
export function enterStage(href: string) {
  window.dispatchEvent(new CustomEvent<string>(ENTER_EVENT, { detail: href }));
}

/** Mounted once in the root layout, so it survives the page change it hides. */
export function StageCurtain() {
  const router = useRouter();
  const path = usePathname();
  const [target, setTarget] = useState<string | null>(null);
  const [closed, setClosed] = useState(false);
  const arrived = target !== null && path === target.split("#")[0];

  useEffect(() => {
    const onEnter = (e: Event) => setTarget((current) => current ?? (e as CustomEvent<string>).detail);
    window.addEventListener(ENTER_EVENT, onEnter);
    return () => window.removeEventListener(ENTER_EVENT, onEnter);
  }, []);

  useEffect(() => {
    if (!target) return;
    router.prefetch(target);
    // One painted frame with the curtain open, so that closing it animates.
    const close = window.setTimeout(() => setClosed(true), 30);
    const go = window.setTimeout(() => router.push(target), 1400);
    // Never leave a visitor behind a closed curtain.
    const giveUp = window.setTimeout(() => window.location.assign(target), 10_000);
    return () => {
      window.clearTimeout(close);
      window.clearTimeout(go);
      window.clearTimeout(giveUp);
    };
  }, [target, router]);

  useEffect(() => {
    if (!arrived) return;
    const open = window.setTimeout(() => setClosed(false), 350);
    const done = window.setTimeout(() => setTarget(null), 1900);
    return () => {
      window.clearTimeout(open);
      window.clearTimeout(done);
    };
  }, [arrived]);

  if (!target) return null;
  return <Curtain open={!closed} eyebrow="Places, everyone" title="Entering the stage" />;
}
