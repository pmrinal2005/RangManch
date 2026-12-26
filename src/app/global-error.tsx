"use client";
import "./globals.css";
import { BrokenScene } from "@/components/common/ErrorBoundary";

/** The last net, for a failure in the shell itself. It has to bring its own page. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en" data-theme="stage">
      <body>
        <title>Something tripped backstage</title>
        <BrokenScene onRetry={reset} />
      </body>
    </html>
  );
}
