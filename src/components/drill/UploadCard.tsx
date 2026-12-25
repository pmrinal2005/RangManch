"use client";
import { FileUp, Info, RotateCcw, ScanText } from "lucide-react";
import { useState, type DragEvent } from "react";
import type { Extraction } from "@/lib/contracts";
import { S } from "@/lib/strings";
import { ACCEPTED_TYPES } from "@/lib/upload";
import { Button, cx } from "../common/Button";
import { PageView } from "./PageView";

export interface PagePreview {
  name: string;
  /** Object URL for images. PDFs show their name only. */
  url: string | null;
}

export function UploadCard({
  reading,
  preview,
  extraction,
  active,
  problem,
  onFile,
  onSample,
  onClear,
}: {
  reading: boolean;
  preview: PagePreview | null;
  extraction: Extraction | null;
  active: string | null;
  problem: string | null;
  onFile: (file: File) => void;
  onSample: () => void;
  onClear: () => void;
}) {
  const [over, setOver] = useState(false);
  const pick = (files: FileList | null) => {
    if (files?.[0]) onFile(files[0]);
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    pick(e.dataTransfer.files);
  };

  if (extraction && !reading) {
    return (
      <>
        <PageView extraction={extraction} active={active} className="rounded-btn border border-line-strong" />
        {extraction.sample && (
          <p className="mt-3 flex gap-2 text-meta text-text-2">
            <Info size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
            {S.drill.sampleNote}
          </p>
        )}
        <Button className="mt-3 w-full" icon={<RotateCcw size={18} strokeWidth={1.75} aria-hidden />} onClick={onClear}>
          {S.drill.another}
        </Button>
      </>
    );
  }
  if (reading) {
    return (
      <div role="status" className="relative grid aspect-[0.74] w-full place-items-center overflow-hidden rounded-btn border border-line-strong bg-white text-[#17131f]">
        {preview?.url ? (
          // The file stays on the device as an object URL, so next/image has nothing to optimise.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview.url} alt="" className="absolute inset-0 size-full object-contain" />
        ) : (
          <span className="grid justify-items-center gap-3 px-6 text-center text-body font-medium">
            <FileUp size={32} strokeWidth={1.75} aria-hidden />
            <span className="break-all">{preview?.name}</span>
          </span>
        )}
        <span aria-hidden className="scan absolute inset-x-0 top-0 h-[16%] bg-linear-to-b from-transparent via-[#5a3fe0]/30 to-transparent" />
        <span className="absolute bottom-3 inline-flex min-h-9 items-center gap-2 rounded-full bg-[#17131f] px-4 text-[14px] font-medium text-white">
          <ScanText size={16} strokeWidth={1.75} aria-hidden />
          {S.drill.reading}
        </span>
      </div>
    );
  }
  const fileInput = (capture: boolean) => (
    <input
      type="file"
      accept={capture ? "image/*" : ACCEPTED_TYPES.join(",")}
      capture={capture ? "environment" : undefined}
      onChange={(e) => {
        pick(e.target.files);
        e.target.value = "";
      }}
      className="sr-only"
    />
  );
  const zone = "press flex min-h-12 w-full cursor-pointer items-center justify-center rounded-btn border px-4 text-body font-semibold has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-violet";
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
      className={cx("grid justify-items-center gap-3 rounded-card border-2 border-dashed px-5 py-9 text-center transition-colors", over ? "border-violet bg-surface-2" : "border-line-strong")}
    >
      <span className="grid size-16 place-items-center rounded-card bg-surface-2 text-violet">
        <FileUp size={32} strokeWidth={1.75} aria-hidden />
      </span>
      <p className="text-[18px] font-semibold leading-6">{S.drill.upload}</p>
      <p className="mb-2 text-body text-text-2">{S.drill.types}</p>
      <label className={cx(zone, "border-transparent bg-accent text-accent-ink")}>
        {S.drill.choose}
        {fileInput(false)}
      </label>
      <label className={cx(zone, "border-line bg-surface-2 md:hidden")}>
        {S.drill.photo}
        {fileInput(true)}
      </label>
      <Button look="quiet" onClick={onSample}>
        {S.drill.sample}
      </Button>
      {problem && (
        <p role="alert" className="text-body font-medium text-danger">
          {problem}
        </p>
      )}
    </div>
  );
}
