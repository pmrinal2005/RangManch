"use client";
import { Clapperboard, RotateCcw } from "lucide-react";
import Link from "next/link";
import { Component, type ReactNode } from "react";
import { S } from "@/lib/strings";
import { Button, buttonStyle } from "./Button";
import { EmptyStage } from "./EmptyStage";
import { STUDIO } from "@/lib/routes";

/** What people see when a screen breaks. Friendly, with two ways out. */
export function BrokenScene({ onRetry }: { onRetry: () => void }) {
  return (
    <section role="alert" className="mx-auto grid min-h-[70dvh] w-full max-w-md content-center justify-items-center px-4 py-10 text-center">
      <EmptyStage className="w-full max-w-xs" />
      <h1 className="mt-6 text-section font-extrabold">{S.error.page}</h1>
      <p className="mt-2 text-body text-text-2">{S.error.pageText}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button look="primary" icon={<RotateCcw size={18} strokeWidth={2} aria-hidden />} onClick={onRetry}>
          {S.error.retry}
        </Button>
        <Link href={`${STUDIO}#showcases`} className={buttonStyle("secondary")}>
          <Clapperboard size={18} strokeWidth={1.75} aria-hidden />
          {S.error.watch}
        </Link>
      </div>
    </section>
  );
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  componentDidCatch(error: unknown) {
    console.warn("[rangmanch] a screen stopped:", error);
  }
  render() {
    return this.state.broken ? <BrokenScene onRetry={() => this.setState({ broken: false })} /> : this.props.children;
  }
}
