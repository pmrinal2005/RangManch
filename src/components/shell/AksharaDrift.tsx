"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { startDrift } from "@/lib/drift/engine";
import { isCalmPath, setDriftSignal } from "@/lib/drift/signals";

/** The ambient letters behind every page. Purely decorative: no clicks, nothing to read out. */
export function AksharaDrift() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const path = usePathname();

  useEffect(() => {
    setDriftSignal({ calmRoute: isCalmPath(path) });
  }, [path]);
  useEffect(() => (canvas.current ? startDrift(canvas.current) : undefined), []);

  return <canvas ref={canvas} aria-hidden className="akshara-drift" data-testid="akshara-drift" />;
}
