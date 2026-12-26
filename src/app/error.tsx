"use client";
import { useEffect } from "react";
import { BrokenScene } from "@/components/common/ErrorBoundary";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.warn("[rangmanch] a page stopped:", error.digest ?? error.message);
  }, [error]);
  return <BrokenScene onRetry={reset} />;
}
