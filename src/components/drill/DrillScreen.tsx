"use client";
import { Drama } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ApiError, call } from "@/lib/api";
import { ExtractResponse, type Extraction } from "@/lib/contracts";
import { engine, useApp } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { ACCEPTED_TYPES, MAX_PAGE_BYTES } from "@/lib/upload";
import { NodeLink, RuleLink } from "./Connectors";
import { NodeCard } from "./NodeCard";
import { RuleCards } from "./RuleCards";
import { UploadCard, type PagePreview } from "./UploadCard";

export default function DrillScreen() {
  const { exhausted, online } = useApp();
  const board = useRef<HTMLDivElement>(null);
  const job = useRef<AbortController | null>(null);
  const [reading, setReading] = useState(false);
  const [preview, setPreview] = useState<PagePreview | null>(null);
  const [extraction, setExtraction] = useState<Extraction | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => () => job.current?.abort(), []);
  useEffect(
    () => () => {
      if (preview?.url) URL.revokeObjectURL(preview.url);
    },
    [preview],
  );

  const read = async (form: FormData, shown: PagePreview) => {
    job.current?.abort();
    const ctl = new AbortController();
    job.current = ctl;
    setProblem(null);
    setPreview(shown);
    setReading(true);
    try {
      const res = await call("extract", form, ExtractResponse, { signal: ctl.signal, timeoutMs: 45_000, onBusy: (s) => engine.toast("busy", "info", s) });
      if (ctl.signal.aborted) return;
      setExtraction(res.extraction);
    } catch (e) {
      if (ctl.signal.aborted) return;
      setProblem(e instanceof ApiError && e.kind === "bad-request" ? S.toast.bad : online ? S.toast.generic : S.toast.network);
    }
    setReading(false);
  };
  const onFile = (file: File) => {
    if (!ACCEPTED_TYPES.includes(file.type)) return setProblem(S.drill.wrongType);
    if (file.size > MAX_PAGE_BYTES) return setProblem(S.drill.tooBig);
    const form = new FormData();
    form.set("file", file, file.name);
    void read(form, { name: file.name, url: file.type.startsWith("image/") ? URL.createObjectURL(file) : null });
  };
  const onSample = () => {
    const form = new FormData();
    form.set("sample", "true");
    void read(form, { name: S.drill.sample, url: null });
  };
  const clear = () => {
    setExtraction(null);
    setPreview(null);
    setActive(null);
    setLink(null);
  };
  const onActive = (id: string, el: HTMLElement) => {
    setActive(id);
    const root = board.current?.getBoundingClientRect();
    const box = board.current?.querySelector(`[data-rule-box="${CSS.escape(id)}"]`)?.getBoundingClientRect();
    if (!root || !box) return;
    const r = el.getBoundingClientRect();
    const x1 = box.right - root.left;
    const y1 = box.top + box.height / 2 - root.top;
    const x2 = r.left - root.left;
    const y2 = r.top + 24 - root.top;
    const bend = Math.max(24, (x2 - x1) / 2);
    setLink(`M${x1} ${y1}C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`);
  };

  return (
    <div className="mx-auto w-full max-w-[1180px] px-4 pb-10 pt-8 md:px-8">
      <header className="mb-7">
        <h1 className="text-hero-sm font-bold tracking-[-0.02em]">{S.drill.title}</h1>
        <p className="mt-1 text-body text-text-2">{S.drill.sub}</p>
      </header>
      <div ref={board} className="relative grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_56px_minmax(0,1fr)_56px_minmax(0,0.78fr)] lg:items-start">
        <NodeCard n="01" title={S.drill.one}>
          <UploadCard reading={reading} preview={preview} extraction={extraction} active={active} problem={problem} onFile={onFile} onSample={onSample} onClear={clear} />
        </NodeCard>
        <div className="lg:pt-3">
          <NodeLink lit={Boolean(extraction)} />
        </div>
        <NodeCard n="02" title={S.drill.two}>
          <RuleCards extraction={extraction} reading={reading} active={active} onActive={onActive} onMake={() => extraction && void engine.submitRules(extraction)} />
        </NodeCard>
        <div className="lg:pt-3">
          <NodeLink lit={false} />
        </div>
        <NodeCard n="03" title={S.drill.three}>
          <div className="mx-auto grid aspect-[9/16] w-full max-w-[260px] place-items-center rounded-stage border-2 border-dashed border-line-strong bg-surface-2 p-5 text-center">
            <p className="grid justify-items-center gap-3 text-body text-text-2">
              <Drama size={32} strokeWidth={1.75} aria-hidden className="text-violet" />
              {S.drill.emptyStage}
            </p>
          </div>
          <p className="mt-4 text-center text-body font-semibold">{S.drill.label}</p>
        </NodeCard>
        <RuleLink d={link} />
      </div>
      {exhausted && <p className="mt-5 text-body text-text-2">{S.quota.usedUp}</p>}
    </div>
  );
}
