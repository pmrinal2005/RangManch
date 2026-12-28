"use client";
import { Download, LoaderCircle, Share2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { buildComic, type ComicFormat } from "@/lib/export/comic";
import { engine } from "@/lib/state/engine";
import { Button, cx } from "../common/Button";
import { Dialog } from "../common/Dialog";

interface Made {
  file: File;
  preview: string;
}

const FORMATS: [ComicFormat, string, string][] = [
  ["webtoon", "Vertical Webtoon", "One tall PNG for chats and stories"],
  ["print", "Printable Comic", "A4 pages as a PDF"],
];

export function ComicDialog({ onClose }: { onClose: () => void }) {
  const [format, setFormat] = useState<ComicFormat>("webtoon");
  const [made, setMade] = useState<Made | null>(null);
  const [status, setStatus] = useState("Getting the panels ready…");
  const [busy, setBusy] = useState(true);
  const run = useRef(0);

  const build = useCallback(async (kind: ComicFormat) => {
    const id = ++run.current;
    setBusy(true);
    setMade(null);
    const data = engine.comic();
    if (!data) {
      setBusy(false);
      return setStatus("The story needs its ending before it can become a comic.");
    }
    try {
      const out = await buildComic(data, kind, (done, total) => {
        // Closed, or the other format was picked: stop drawing panels nobody will see.
        if (run.current !== id) throw new DOMException("replaced", "AbortError");
        setStatus(done < total ? `Drawing panel ${done + 1} of ${total}…` : "Putting the pages together…");
      });
      if (run.current !== id) return;
      setMade({ file: new File([out.blob], out.name, { type: out.blob.type }), preview: URL.createObjectURL(out.preview) });
      setStatus("Your comic is ready.");
    } catch (e) {
      if (run.current !== id) return;
      console.warn("[rangmanch] comic failed:", e);
      if (run.current === id) setStatus("The comic could not be made on this device. Try the other format.");
    }
    if (run.current === id) setBusy(false);
  }, []);

  useEffect(() => {
    const id = setTimeout(() => void build(format), 60);
    return () => clearTimeout(id);
  }, [format, build]);
  useEffect(() => () => void (made && URL.revokeObjectURL(made.preview)), [made]);
  // Closing the dialog abandons whatever is still being built.
  useEffect(
    () => () => {
      run.current++;
    },
    [],
  );

  const save = () => {
    if (!made) return;
    const url = URL.createObjectURL(made.file);
    const a = document.createElement("a");
    a.href = url;
    a.download = made.file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  const canShare = made !== null && typeof navigator.canShare === "function" && navigator.canShare({ files: [made.file] });

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Export Comic / Webtoon"
      footer={
        <>
          {canShare && (
            <Button icon={<Share2 size={16} aria-hidden />} onClick={() => void navigator.share({ files: [made!.file] }).catch(() => undefined)}>
              Share
            </Button>
          )}
          <Button look="primary" disabled={!made} icon={<Download size={16} aria-hidden />} onClick={save}>
            Download
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Format">
          {FORMATS.map(([id, name, note]) => (
            <button
              key={id}
              type="button"
              aria-pressed={format === id}
              onClick={() => {
                if (id === format) return;
                // The old file goes at once, so Download can never hand out the other format.
                run.current++;
                setMade(null);
                setBusy(true);
                setFormat(id);
              }}
              className={cx("press rounded-card border-2 px-3 py-2 text-left", format === id ? "border-focus bg-surface-2" : "border-line")}
            >
              <span className="block text-body font-extrabold">{name}</span>
              <span className="block text-tiny text-text-2">{note}</span>
            </button>
          ))}
        </div>
        <p role="status" className="flex items-center gap-2 text-body font-semibold">
          {busy && <LoaderCircle size={18} className="animate-spin motion-reduce:animate-none" aria-hidden />}
          {status}
        </p>
        {made && (
          <div className="max-h-[42dvh] overflow-y-auto rounded-btn border border-line">
            {/* eslint-disable-next-line @next/next/no-img-element -- generated on this device */}
            <img src={made.preview} alt="Preview of your comic" className="w-full" />
          </div>
        )}
      </div>
    </Dialog>
  );
}
