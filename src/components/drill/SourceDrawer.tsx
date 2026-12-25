"use client";
import type { Extraction } from "@/lib/contracts";
import { S } from "@/lib/strings";
import { Sheet } from "../common/Sheet";
import { PageCrop, PageView } from "./PageView";

export function SourceDrawer({
  open,
  onOpenChange,
  source,
  rule,
  container,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  source: Extraction;
  rule?: Extraction["rules"][number];
  container: HTMLElement | null;
}) {
  const shown = rule ?? source.rules[0];
  return (
    <Sheet wide open={open} onOpenChange={onOpenChange} title={S.drill.sourceTitle} description={S.drill.sourceSub} container={container}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1.6fr_1fr]">
        <figure>
          <figcaption className="mb-2 text-meta text-text-2">
            {S.drill.onPage} ({S.drill.page(shown.page)})
          </figcaption>
          <PageCrop extraction={source} box={shown.box} />
        </figure>
        <div>
          <p className="mb-2 text-meta text-text-2">{S.drill.words}</p>
          <p lang="en" className="text-body font-semibold">
            {shown.text}
          </p>
        </div>
      </div>
      <PageView extraction={source} active={shown.id} className="mt-5 rounded-btn border border-line-strong" />
      {source.sample && <p className="mt-3 text-meta text-text-2">{S.drill.sampleNote}</p>}
      <p className="mt-4 text-body font-semibold">{S.drill.label}</p>
    </Sheet>
  );
}
