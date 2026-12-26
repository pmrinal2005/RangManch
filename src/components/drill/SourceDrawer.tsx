"use client";
import type { Extraction } from "@/lib/contracts";
import { useApp } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { Sheet } from "../common/Sheet";
import { PageCrop, PageView } from "./PageView";

/** Where the current scene comes from: the crop, and the exact words. */
export function SourceDrawer({
  open,
  onOpenChange,
  source,
  image,
  rule,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  source: Extraction;
  image?: string | null;
  rule?: Extraction["rules"][number];
}) {
  const { sampleServer } = useApp();
  const shown = rule ?? source.rules[0];
  if (!shown) return null;
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={S.drill.sourceTitle} description={S.drill.sourceSub} width="md:w-[460px]">
      <p className="mb-2 text-meta text-text-2">
        {S.drill.onPage} ({S.drill.page(shown.page)})
      </p>
      <PageCrop extraction={source} image={image} box={shown.box} />
      <p className="mb-1 mt-4 text-meta text-text-2">{S.drill.words}</p>
      <p lang="en" className="text-[17px] font-bold leading-6">
        {shown.text}
      </p>
      <PageView extraction={source} image={image} active={shown.id} className="mt-5 rounded-btn border border-line-strong" />
      {source.sample && <p className="mt-3 text-meta text-text-2">{sampleServer ? S.drill.sampleNote : S.drill.sampleLive}</p>}
      <p className="mt-4 text-body font-bold">{S.drill.label}</p>
    </Sheet>
  );
}
