"use client";
import { Check, ChevronDown, Download, LoaderCircle, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { cancelExport, FORMATS, startExport, useExportJob } from "@/lib/export/job";
import { videoType } from "@/lib/export/video";
import { useApp } from "@/lib/state/engine";
import { exportBlock } from "@/lib/state/transcript";
import { S } from "@/lib/strings";
import { Button, cx } from "../common/Button";

/** Locked until the whole story, along the chosen path, is ready. */
export function ExportCard() {
  const state = useApp();
  const job = useExportJob();
  const [open, setOpen] = useState(false);
  const block = exportBlock(state);
  const busy = job.running !== null;
  const shown = open && !block && !busy;
  const icon = { size: 18, strokeWidth: 1.75, "aria-hidden": true } as const;
  const result = job.storyId === state.story?.id ? job.result : null;

  return (
    <section aria-label={S.export.title}>
      <Button
        look="primary"
        className="w-full"
        disabled={Boolean(block) || busy}
        aria-expanded={shown}
        aria-controls="export-formats"
        aria-describedby="export-note"
        title={block ?? undefined}
        onClick={() => setOpen(!open)}
        icon={busy ? <LoaderCircle {...icon} className="animate-spin motion-reduce:animate-none" /> : <Download {...icon} />}
      >
        {job.running === "video" ? S.export.recording(job.progress) : busy ? S.export.preparing : S.export.button}
        {!busy && <ChevronDown {...icon} className={cx("transition-transform", shown && "rotate-180")} />}
      </Button>
      <p id="export-note" className="mt-2 text-meta text-text-2">
        {job.running === "video" ? S.export.recordingHint : (block ?? S.export.ready)}
      </p>
      {job.running === "video" && (
        <Button className="mt-2 w-full !min-h-11" onClick={cancelExport}>
          {S.export.cancel}
        </Button>
      )}
      {shown && (
        <div id="export-formats" role="group" aria-label={S.export.choose} className="mt-3 grid gap-1.5">
          {FORMATS.map((f) => {
            const off = f.id === "video" && !videoType();
            return (
              <button
                key={f.id}
                type="button"
                disabled={off}
                onClick={() => {
                  setOpen(false);
                  void startExport(f.id);
                }}
                className="press flex min-h-12 items-center justify-between gap-3 rounded-btn border border-line bg-surface-2 px-3 py-2 text-left hover:border-line-strong disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span className="min-w-0">
                  <span className="block text-body font-semibold">{f.name}</span>
                  <span className="block text-tiny text-text-2">{off ? S.export.noVideo : f.note}</span>
                </span>
                <span className="shrink-0 text-tiny font-bold text-text-2">{f.ext}</span>
              </button>
            );
          })}
        </div>
      )}
      <div role="status">
        {result && !busy && (
          <p className="mt-2 flex gap-2 text-meta font-semibold">
            {result.ok ? <Check {...icon} size={16} className="mt-px shrink-0 text-ok" /> : <TriangleAlert {...icon} size={16} className="mt-px shrink-0 text-danger" />}
            <span className="min-w-0 break-words">{result.text}</span>
          </p>
        )}
      </div>
    </section>
  );
}
