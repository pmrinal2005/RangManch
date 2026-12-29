"use client";
import { FileUp, Info, RotateCcw, Trash2 } from "lucide-react";
import { useState, type DragEvent } from "react";
import type { Extraction } from "@/lib/contracts";
import { LANG_CODES } from "@/lib/contracts";
import { useApp } from "@/lib/state/engine";
import { LANGUAGE_NAMES, S } from "@/lib/strings";
import { ACCEPTED_TYPES } from "@/lib/upload";
import { Button, buttonStyle, cx } from "../common/Button";
import { PageView } from "./PageView";

export interface PagePreview {
  name: string;
  /** Object URL for pictures. PDFs show their name only. */
  url: string | null;
}

const RING = "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus";

function FileField({ camera, disabled, onFile }: { camera?: boolean; disabled?: boolean; onFile: (file: File) => void }) {
  return (
    <input
      type="file"
      accept={camera ? "image/*" : ACCEPTED_TYPES.join(",")}
      capture={camera ? "environment" : undefined}
      disabled={disabled}
      onChange={(e) => {
        const file = e.target.files?.[0];
        if (file) onFile(file);
        e.target.value = "";
      }}
      className="sr-only"
    />
  );
}

export function UploadCard({
  reading,
  preview,
  extraction,
  active,
  problem,
  blocked,
  language,
  onLanguage,
  onFile,
  onSample,
  onRemove,
}: {
  reading: boolean;
  preview: PagePreview | null;
  extraction: Extraction | null;
  active: string | null;
  problem: string | null;
  /** Why uploading is switched off, or null. */
  blocked: string | null;
  onFile: (file: File) => void;
  onSample: () => void;
  onRemove: () => void;
  /** "" means let the reader work it out. */
  language: string;
  onLanguage: (language: string) => void;
}) {
  const { sampleServer } = useApp();
  const [over, setOver] = useState(false);
  const icon = { size: 18, strokeWidth: 1.75, "aria-hidden": true } as const;

  if (reading || extraction) {
    return (
      <>
        {extraction && !reading ? (
          // A tall page is narrowed so the buttons under it stay on screen.
          <div className="mx-auto w-full" style={{ maxWidth: `max(220px, calc((100dvh - 360px) * ${extraction.page.aspect}))` }}>
            <PageView extraction={extraction} image={extraction.sample ? null : preview?.url} active={active} className="rounded-btn border border-line-strong" />
          </div>
        ) : (
          <div role="status" className="page-sheet relative grid aspect-[0.74] w-full place-items-center overflow-hidden rounded-btn border border-line-strong bg-white text-[#17131f]">
            {preview?.url ? (
              // The file stays on the device as an object URL, so next/image has nothing to optimise.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview.url} alt="" className="absolute inset-0 size-full object-contain" />
            ) : (
              <span className="grid justify-items-center gap-3 px-6 text-center text-body font-semibold">
                <FileUp size={32} strokeWidth={1.75} aria-hidden />
                <span className="break-all">{preview?.name}</span>
              </span>
            )}
            <span aria-hidden className="scan absolute inset-x-0 top-0 h-[16%] bg-linear-to-b from-transparent via-[#5a3fe0]/35 to-transparent" />
            <span className="absolute bottom-3 inline-flex min-h-9 items-center rounded-full bg-primary px-4 text-meta font-semibold text-primary-ink">{S.drill.reading}</span>
          </div>
        )}
        {extraction?.sample && !reading && (
          <p className="mt-3 flex gap-2 text-meta text-text-2">
            <Info size={16} strokeWidth={1.75} aria-hidden className="mt-px shrink-0" />
            {sampleServer ? S.drill.sampleNote : S.drill.sampleLive}
          </p>
        )}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <label className={buttonStyle("secondary", cx(RING, blocked ? "pointer-events-none opacity-50" : "cursor-pointer"))}>
            <RotateCcw {...icon} />
            {S.drill.replace}
            <FileField disabled={Boolean(blocked)} onFile={onFile} />
          </label>
          <Button icon={<Trash2 {...icon} />} onClick={onRemove}>
            {S.drill.remove}
          </Button>
        </div>
      </>
    );
  }

  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const file = e.dataTransfer.files[0];
    if (file && !blocked) onFile(file);
  };
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
      className={cx("grid justify-items-center gap-3 rounded-card border-2 border-dashed px-5 py-9 text-center transition-colors duration-150", over ? "border-focus bg-surface-2" : "border-line-strong")}
    >
      <span className="grid size-14 place-items-center rounded-card bg-surface-2 text-focus">
        <FileUp size={26} strokeWidth={1.75} aria-hidden />
      </span>
      <div>
        <p className="text-[17px] font-bold leading-6">{S.drill.drop}</p>
        <p className="mt-0.5 text-meta text-text-2">{S.drill.types}</p>
      </div>
      <label className="grid w-full gap-1 text-left text-meta text-text-2">
        {S.drill.pageLang}
        <select value={language} onChange={(e) => onLanguage(e.target.value)} className={cx("min-h-11 rounded-btn border border-line-strong bg-surface-1 px-3 text-body text-text")}>
          <option value="">{S.drill.pageLangAuto}</option>
          {LANG_CODES.map((code) => (
            <option key={code} value={code}>
              {LANGUAGE_NAMES[code].native}
            </option>
          ))}
        </select>
      </label>
      <label className={buttonStyle("primary", cx("w-full", RING, blocked ? "pointer-events-none opacity-50" : "cursor-pointer"))}>
        {S.drill.choose}
        <FileField disabled={Boolean(blocked)} onFile={onFile} />
      </label>
      <label className={buttonStyle("secondary", cx("w-full md:hidden", RING, blocked ? "pointer-events-none opacity-50" : "cursor-pointer"))}>
        {S.drill.photo}
        <FileField camera disabled={Boolean(blocked)} onFile={onFile} />
      </label>
      <Button look="quiet" disabled={Boolean(blocked)} onClick={onSample}>
        {S.drill.sample}
      </Button>
      {(problem || blocked) && (
        <p role="alert" className={cx("text-body font-semibold", problem && !blocked ? "text-danger" : "text-text")}>
          {blocked ?? problem}
        </p>
      )}
    </div>
  );
}
