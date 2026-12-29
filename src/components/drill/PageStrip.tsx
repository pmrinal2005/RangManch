"use client";
import * as Popover from "@radix-ui/react-popover";
import { ChevronDown, FileUp, RotateCcw, Trash2 } from "lucide-react";
import type { Ref } from "react";
import type { Extraction } from "@/lib/contracts";
import { useApp } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { ACCEPTED_TYPES } from "@/lib/upload";
import { cx } from "../common/Button";
import { PageView } from "./PageView";
import type { PagePreview } from "./UploadCard";

const TOOL = "press grid size-10 @max-[290px]:size-9 shrink-0 place-items-center rounded-btn border border-line bg-surface-2 text-text hover:border-line-strong";

/** Card 01 while a drill runs: one slim line. The whole page is a click away and floats over the layout. */
export function PageStrip({
  ref,
  extraction,
  preview,
  active,
  blocked,
  onFile,
  onRemove,
}: {
  ref?: Ref<HTMLElement>;
  extraction: Extraction;
  preview: PagePreview | null;
  active: string | null;
  blocked: string | null;
  onFile: (file: File) => void;
  onRemove: () => void;
}) {
  const { sampleServer } = useApp();
  const image = extraction.sample ? null : preview?.url;
  const icon = { size: 17, strokeWidth: 1.75, "aria-hidden": true } as const;
  return (
    <section ref={ref} aria-label={S.drill.one} className="card @container flex min-w-0 scroll-mt-4 items-center gap-2 p-2">
      <span className="grid h-7 w-9 shrink-0 place-items-center rounded-chip bg-surface-2 text-meta font-extrabold text-focus">01</span>
      <Popover.Root>
        <Popover.Trigger aria-label={S.drill.showPage} className="group press flex min-w-0 flex-1 items-center gap-2 rounded-btn p-1 text-left hover:bg-surface-2">
          <span className="page-sheet @max-[290px]:hidden grid h-10 w-8 shrink-0 place-items-center overflow-hidden rounded-[4px] border border-line-strong bg-white text-[#17131f]">
            {image ? (
              // The file stays on the device as an object URL, so next/image has nothing to optimise.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={image} alt="" className="size-full object-cover object-top" />
            ) : (
              <FileUp {...icon} />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-body font-bold leading-5">{S.drill.one}</span>
            <span className="block truncate text-tiny text-text-2">{preview?.name ?? S.drill.page(extraction.page.number)}</span>
          </span>
          <ChevronDown size={16} aria-hidden className="@max-[290px]:hidden shrink-0 text-text-2 transition-transform group-data-[state=open]:rotate-180" />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={10}
            collisionPadding={12}
            aria-label={S.drill.one}
            className="pop z-[60] w-[min(420px,calc(100vw-24px))] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto rounded-card border border-line-strong bg-overlay p-3 text-text shadow-float outline-none"
          >
            <PageView extraction={extraction} image={image} active={active} className="rounded-btn border border-line-strong" />
            {extraction.sample && <p className="mt-2 text-meta text-text-2">{sampleServer ? S.drill.sampleNote : S.drill.sampleLive}</p>}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <label title={S.drill.replace} className={cx(TOOL, "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus", blocked ? "pointer-events-none opacity-50" : "cursor-pointer")}>
        <RotateCcw {...icon} />
        <span className="sr-only">{S.drill.replace}</span>
        <input
          type="file"
          accept={ACCEPTED_TYPES.join(",")}
          disabled={Boolean(blocked)}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onFile(file);
            e.target.value = "";
          }}
          className="sr-only"
        />
      </label>
      <button type="button" aria-label={S.drill.remove} title={S.drill.remove} onClick={onRemove} className={TOOL}>
        <Trash2 {...icon} />
      </button>
    </section>
  );
}
