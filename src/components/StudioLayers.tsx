"use client";
import { useEffect } from "react";
import dynamic from "next/dynamic";
import { engine } from "@/lib/state/engine";
import { openLayer, useLayer } from "@/lib/studio";
import { useCreation } from "@/lib/voices/api";

const VoiceStudio = dynamic(() => import("./voices/VoiceStudio").then((m) => m.VoiceStudio), { ssr: false });
const ReelDialog = dynamic(() => import("./reel/ReelDialog").then((m) => m.ReelDialog), { ssr: false });
const close = () => openLayer(null);

/** The one place the voice studio and reel exporter are mounted. */
export function StudioLayers() {
  const layer = useLayer();
  const { made, error } = useCreation();
  // A voice that finishes after its dialog was closed still says so.
  useEffect(() => {
    if (layer === "voices") return;
    if (made) engine.toast(`${made.name}'s voice is ready. Find it in My Voices.`);
    else if (error) engine.toast(error, "error");
  }, [made, error]); // eslint-disable-line react-hooks/exhaustive-deps
  return layer === "voices" ? <VoiceStudio onClose={close} /> : layer === "reel" ? <ReelDialog onClose={close} /> : null;
}
