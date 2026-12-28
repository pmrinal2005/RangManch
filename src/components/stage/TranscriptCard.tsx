"use client";
import { ArrowDownToLine, Check, Copy, LoaderCircle } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { engine, useApp } from "@/lib/state/engine";
import { activeRowKey, buildTranscript, type TranscriptRow, type TranscriptSection } from "@/lib/state/transcript";
import { LANGUAGE_NAMES, S } from "@/lib/strings";
import { cx, IconButton } from "../common/Button";

const asText = (sections: TranscriptSection[]) =>
  sections.map((s) => [s.title, ...s.rows.map((r) => (r.speaker ? `${r.speaker}: ${r.text}` : r.text))].join("\n")).join("\n\n");

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Plain http and some in-app browsers have no clipboard API.
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    const host = document.querySelector("[role=dialog]") ?? document.body;
    host.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

/** The captions as a page: grows with the story and follows the line being spoken. */
export function TranscriptCard({ onJump }: { onJump?: () => void }) {
  const state = useApp();
  const { language, translating, error, path, chapter } = state;
  const sections = buildTranscript(state);
  const active = activeRowKey(state);
  const total = sections.reduce((n, s) => n + s.rows.length, 0);
  const box = useRef<HTMLDivElement>(null);
  const [follow, setFollow] = useState(true);
  const [copied, setCopied] = useState(false);
  const canSeek = engine.canReplay && !translating && !error;

  const rowNode = useCallback(() => (active ? (box.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(active)}"]`) ?? null) : null), [active]);

  // Scrolls only this box, never the page.
  useEffect(() => {
    const el = box.current;
    const row = rowNode();
    if (!follow || !el || !row) return;
    el.scrollTo({ top: row.offsetTop - (el.clientHeight - row.offsetHeight) / 2, behavior: engine.reduced ? "auto" : "smooth" });
  }, [rowNode, follow, total, language]);

  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(id);
  }, [copied]);

  /** A hand on the list wins over auto-scroll. */
  const hold = () => {
    const el = box.current;
    if (el && el.scrollHeight > el.clientHeight) setFollow(false);
  };
  /** Back at the end with the current line in view: follow again. */
  const settle = () => {
    const el = box.current;
    const row = rowNode();
    if (follow || !el || !row) return;
    const visible = row.offsetTop >= el.scrollTop && row.offsetTop + row.offsetHeight <= el.scrollTop + el.clientHeight;
    if (visible && el.scrollTop + el.clientHeight >= el.scrollHeight - 4) setFollow(true);
  };

  const go = (row: TranscriptRow) => {
    setFollow(true);
    engine.seekLine(row.slot, row.lineId, row.chapter);
    onJump?.();
  };

  return (
    <section aria-label={S.transcript.title}>
      <div className="flex items-center gap-2 py-1 pl-4 pr-1.5">
        <h3 className="text-body font-bold">{S.transcript.title}</h3>
        {language && (
          <span lang={language} className="min-w-0 truncate rounded-chip bg-surface-2 px-2 py-0.5 text-tiny font-semibold text-text-2">
            {LANGUAGE_NAMES[language].native}
          </span>
        )}
        <span className="flex-1" />
        <IconButton
          label={copied ? S.transcript.copied : S.transcript.copy}
          side="left"
          disabled={!total || Boolean(translating)}
          onClick={async () => {
            if (await copy(asText(sections))) setCopied(true);
            else engine.toast(S.transcript.copyFailed, "error");
          }}
        >
          {copied ? <Check size={18} strokeWidth={2} aria-hidden className="text-ok" /> : <Copy size={18} strokeWidth={1.75} aria-hidden />}
        </IconButton>
      </div>
      <div role="status">
        {translating && (
          <p className="flex items-center gap-2 border-t border-line px-4 py-2 text-meta text-text-2">
            <LoaderCircle size={14} strokeWidth={2} aria-hidden className="animate-spin motion-reduce:animate-none" />
            {S.transcript.updating}
          </p>
        )}
      </div>
      <div className="relative">
        <div
          ref={box}
          tabIndex={0}
          aria-label={S.transcript.title}
          aria-busy={Boolean(translating)}
          onWheel={hold}
          onTouchMove={hold}
          onPointerDown={(e) => e.target === e.currentTarget && hold()}
          onKeyDown={(e) => ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"].includes(e.key) && hold()}
          onScroll={settle}
          className={cx("relative max-h-80 overflow-y-auto overscroll-contain border-t border-line px-2 py-2 -outline-offset-2 transition-opacity", translating && "opacity-50")}
        >
          {!total && <p className="px-2 py-1 text-body text-text-2">{S.transcript.empty}</p>}
          {sections.map((section) => (
            <div key={section.id} className="mb-2 last:mb-0">
              <h4 className="px-2 pb-0.5 pt-1 text-tiny font-bold text-text-2">{section.title}</h4>
              <ul>
                {section.rows.map((row) => {
                  const on = row.key === active;
                  const usable = canSeek && (row.slot.startsWith("ending") && row.chapter === chapter ? path !== null : true);
                  return (
                    <li key={row.key} data-key={row.key}>
                      <button
                        type="button"
                        disabled={!usable}
                        title={usable ? S.transcript.goTo : undefined}
                        aria-current={on ? "true" : undefined}
                        onClick={() => go(row)}
                        className={cx(
                          "block w-full break-words rounded-chip border-l-[3px] px-2 py-1 text-left text-body disabled:cursor-default",
                          on ? "border-focus bg-surface-2 text-text" : "border-transparent text-text-2 enabled:hover:bg-surface-2 enabled:hover:text-text",
                          section.id === "choice" && "font-semibold text-text",
                        )}
                      >
                        <span lang={language ?? undefined} className="block">
                          {row.speaker && <strong className="font-bold text-text">{row.speaker}: </strong>}
                          {row.text}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
        {!follow && active && (
          <button
            type="button"
            onClick={() => setFollow(true)}
            className="press absolute bottom-2 left-1/2 flex min-h-9 -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border border-line-strong bg-overlay px-3 text-meta font-semibold text-text shadow-float"
          >
            <ArrowDownToLine size={14} strokeWidth={2} aria-hidden />
            {S.transcript.follow}
          </button>
        )}
      </div>
    </section>
  );
}
