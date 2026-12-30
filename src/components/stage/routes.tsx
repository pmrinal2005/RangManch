"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { findShowcase } from "@/fixtures/showcases";
import { audioUrl } from "@/fixtures/stories";
import { engine, useApp } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { Missing } from "../common/Missing";
import { ProjectSetup } from "../setup/ProjectSetup";
import { StageScreen } from "./StageScreen";
import { STUDIO } from "@/lib/routes";

/** /story/new. The story starts on Home; opened cold, there is nothing to show here. */
export function LiveStage() {
  const router = useRouter();
  const { phase } = useApp();
  useEffect(() => {
    if (engine.get().phase === "home") router.replace(STUDIO);
  }, [router]);
  // Also while a cancelled story is on its way home.
  return phase === "home" ? <div className="min-h-dvh" /> : <StageScreen />;
}

/** /showcase/[slug]. Bundled with the app: no API calls. */
export function ShowcaseStage({ slug }: { slug: string }) {
  const router = useRouter();
  const [ready, setReady] = useState<string | null>(null);
  const s = findShowcase(slug);
  // The viewer picks a screen first. The stage opens in that shape.
  if (s && ready !== slug)
    return (
      <div className="min-h-dvh">
        <ProjectSetup
          kind="showcase"
          subtitle={s.title}
          onStart={({ aspect }) => {
            setReady(slug);
            void engine.player.unlock();
            void engine.openShowcase(s, (line, lang) => audioUrl(s.id, lang, line), aspect);
          }}
          onCancel={() => router.push(STUDIO)}
        />
      </div>
    );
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
