"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { findShowcase } from "@/fixtures/showcases";
import { audioUrl } from "@/fixtures/stories";
import { engine, useApp } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { Missing } from "../common/Missing";
import { StageScreen } from "./StageScreen";

/** /story/new. The story starts on Home; opened cold, there is nothing to show here. */
export function LiveStage() {
  const router = useRouter();
  const { phase } = useApp();
  useEffect(() => {
    if (engine.get().phase === "home") router.replace("/");
  }, [router]);
  // Also while a cancelled story is on its way home.
  return phase === "home" ? <div className="min-h-dvh" /> : <StageScreen />;
}

/** /showcase/[slug]. Bundled with the app: no API calls. */
export function ShowcaseStage({ slug }: { slug: string }) {
  useEffect(() => {
    const s = findShowcase(slug);
    if (s) void engine.openShowcase(s, (line, lang) => audioUrl(s.id, lang, line));
  }, [slug]);
  return <StageScreen />;
}

/** /story/[id]. Read from this device: no API calls. */
export function ReplayStage({ id }: { id: string }) {
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    let here = true;
    void engine.openReplay(id).then((found) => here && setMissing(!found));
    return () => {
      here = false;
    };
  }, [id]);
  return missing ? <Missing text={S.missing.saved} /> : <StageScreen />;
}
