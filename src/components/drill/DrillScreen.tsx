"use client";
import { ChevronLeft } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { ApiError, call } from "@/lib/api";
import { ExtractResponse, type Extraction } from "@/lib/contracts";
import { pdfPageUrl } from "@/lib/pdfPage";
import { engine, useApp } from "@/lib/state/engine";
import { isAsking } from "@/lib/state/machine";
import { S } from "@/lib/strings";
import { ACCEPTED_TYPES, MAX_PAGE_BYTES } from "@/lib/upload";
import { cx } from "../common/style";
import { introsOn } from "@/lib/companion/banter";
import { AppLink } from "../shell/AppLink";
import { ThemeToggle } from "../shell/ThemeToggle";
import { MenuButton, StatePill } from "../shell/TopNav";
import { DrawingQueue } from "../stage/DrawingQueue";
import { Stage } from "../stage/Stage";
import { useSceneRule, useSource } from "../stage/StageScreen";
import { Stepper } from "../stage/Stepper";
import { Timeline } from "../stage/Timeline";
import { Connector } from "./Connectors";
import { InlineRename } from "../common/Rename";
import { ProjectSetup } from "../setup/ProjectSetup";
import { ScreenSwitcher } from "../setup/ScreenSwitcher";
import { useDocumentTitle } from "@/lib/hooks/useDocumentTitle";
import { useMedia } from "@/lib/hooks/useMedia";
import { PageStrip } from "./PageStrip";
import { RuleCards } from "./RuleCards";
import { SourceDrawer } from "./SourceDrawer";
import { UploadCard, type PagePreview } from "./UploadCard";
import { STUDIO } from "@/lib/routes";

/** Room for the whole drill on one screen. Smaller screens stack and scroll. */
const FIT_QUERY = "(min-width: 900px) and (min-height: 600px)";

function NumberedCard({ n, title, aside, ref, className, children }: { className?: string; n: string; title: string; aside?: ReactNode; ref?: Ref<HTMLElement>; children: ReactNode }) {
  return (
    <section ref={ref} aria-label={title} className={cx("card min-w-0 scroll-mt-4 self-start p-4 md:p-5", className)}>
      <header className="mb-4 flex items-center gap-3">
        <span className="grid h-7 w-9 place-items-center rounded-chip bg-surface-2 text-meta font-extrabold text-focus">{n}</span>
        <h2 className="flex-1 text-[17px] font-bold leading-6">{title}</h2>
        {aside}
      </header>
      {children}
    </section>
  );
}

/** Optional: pure rule-only reading when switched off. Rules are identical either way. */
function IntrosToggle() {
  const [on, setOn] = useState(introsOn);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      title="Character intros before each rule"
      aria-label="Character intros"
      onClick={() => {
        setOn(!on);
        engine.setIntros(!on);
      }}
      className={cx("press flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-meta font-bold", on ? "border-focus bg-surface-2 text-text" : "border-line-strong text-text-2")}
    >
      <span aria-hidden className={cx("size-2.5 rounded-full", on ? "bg-focus" : "bg-line-strong")} />
      <span className="max-sm:hidden">Character intros</span>
      <span className="sm:hidden">Intros</span>
    </button>
  );
}

/** Three steps on paper: the page, the rules, the drill. Nothing here is ever saved. */
export default function DrillScreen() {
  const { exhausted, online, phase, sampleServer, projectName, brief, slot, outcome } = useApp();
  const [setting, setSetting] = useState(false);
  const running = phase !== "home";
  useDocumentTitle(running ? projectName : null);
  const job = useRef<AbortController | null>(null);
  const top = useRef<HTMLElement>(null);
  const stage = useRef<HTMLElement>(null);
  const [reading, setReading] = useState(false);
  const [preview, setPreview] = useState<PagePreview | null>(null);
  const [extraction, setExtraction] = useState<Extraction | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [pageLang, setPageLang] = useState("");
  const rule = useSceneRule();
  const src = useSource();
  const blocked = !online ? S.composer.offline : exhausted && !running ? S.composer.usedUp : null;
  const image = extraction && !extraction.sample ? (preview?.url ?? null) : null;

  useEffect(
    () => () => {
      if (preview?.url) URL.revokeObjectURL(preview.url);
    },
    [preview],
  );

  const read = useCallback(async (form: FormData, shown: PagePreview) => {
    job.current?.abort();
    const ctl = new AbortController();
    job.current = ctl;
    if (engine.get().phase !== "home") engine.reset();
    setProblem(null);
    setExtraction(null);
    setActive(null);
    setPreview(shown);
    setReading(true);
    try {
      const res = await call("extract", form, ExtractResponse, { signal: ctl.signal, timeoutMs: 45_000, onBusy: (s) => engine.toast("busy", "info", s) });
      if (ctl.signal.aborted) return;
      setExtraction(res.extraction);
    } catch (e) {
      if (ctl.signal.aborted) return;
      setPreview(null);
      if (e instanceof ApiError && e.kind === "quota") {
        engine.showcaseMode();
        return setReading(false);
      }
      setProblem(e instanceof ApiError && e.kind === "bad-request" ? S.toast.bad : e instanceof ApiError && e.kind === "network" ? S.toast.network : S.toast.generic);
    }
    setReading(false);
  }, []);

  const onFile = useCallback(
    (file: File) => {
      if (!ACCEPTED_TYPES.includes(file.type)) return setProblem(S.drill.wrongType);
      if (file.size > MAX_PAGE_BYTES) return setProblem(S.drill.tooBig);
      const form = new FormData();
      form.set("file", file, file.name);
      if (pageLang) form.set("language", pageLang);
      const shown: PagePreview = { name: file.name, url: file.type.startsWith("image/") ? URL.createObjectURL(file) : null };
      void read(form, shown);
      if (file.type === "application/pdf") {
        // Fill the picture in when it is ready, unless the page has been replaced meanwhile.
        void pdfPageUrl(file).then((url) => {
          if (url) setPreview((now) => (now === shown ? { ...shown, url } : now));
        });
      }
    },
    [read, pageLang],
  );
  useEffect(() => {
    // A page chosen on Home is waiting in memory.
    const id = setTimeout(() => {
      const file = engine.takePage();
      if (file) onFile(file);
    }, 0);
    return () => {
      clearTimeout(id);
      job.current?.abort();
    };
  }, [onFile]);

  const onSample = () => {
    const form = new FormData();
    form.set("sample", "true");
    void read(form, { name: S.drill.sample, url: null });
  };
  const show = (el: HTMLElement | null) => el?.scrollIntoView({ block: "start", behavior: engine.reduced ? "auto" : "smooth" });
  const clear = () => {
    job.current?.abort();
    engine.reset();
    setReading(false);
    setExtraction(null);
    setPreview(null);
    setActive(null);
    setProblem(null);
    show(top.current);
  };
  const make = () => {
    if (extraction) setSetting(true);
  };
  // With room for it, a running drill is one screen: nothing below the fold.
  const roomy = useMedia(FIT_QUERY);
  const fit = running && roomy;
  // One screen: start at its top. Stacked: bring the stage into view once it is there.
  useEffect(() => {
    if (!running) return;
    if (window.matchMedia(FIT_QUERY).matches) window.scrollTo({ top: 0 });
    else stage.current?.scrollIntoView({ block: "start", behavior: engine.reduced ? "auto" : "smooth" });
  }, [running, roomy]);
  const lit = active ?? rule?.id ?? null;
  const ending = slot.startsWith("ending") && Boolean(outcome);
  const at = rule && extraction ? extraction.rules.findIndex((r) => r.id === rule.id) + 1 : 0;
  const total = extraction?.rules.length ?? 0;
  const where = ending ? S.drill.ruleResult(at, total, outcome?.verdict === "safe") : slot === "question" ? S.drill.ruleQuestion(at, total) : S.drill.ruleOf(at, total);
  const badge = ending ? S.drill.ruleAnswered : slot === "question" ? S.drill.ruleAsked : S.drill.ruleNow;

  return (
    <div className={cx("drill-page mx-auto w-full max-w-[1320px] px-4 pb-10 md:px-6", fit && "drill-fit")}>
      <div className="drill-top">
      <header className="flex min-h-14 items-center gap-1 pt-[env(safe-area-inset-top)]">
        <MenuButton className="-ml-2" />
        <AppLink href={STUDIO} className="drill-home press -ml-1 flex h-11 items-center gap-1 rounded-btn pl-1.5 pr-3 text-body font-semibold text-text-2 hover:bg-surface-2 hover:text-text md:-ml-2">
          <ChevronLeft size={20} strokeWidth={1.75} aria-hidden />
          {S.nav.home}
        </AppLink>
        <span className="flex-1" />
        <StatePill />
        <ThemeToggle />
      </header>
      <div className="drill-title mb-6 mt-2 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <h1 className="text-[34px] font-extrabold leading-10 tracking-[-0.02em]">{S.drill.title}</h1>
          <p className="mt-1 text-body text-text-2">{S.drill.sub}</p>
        </div>
        <p className="rounded-btn border border-line-strong bg-surface-1 px-3.5 py-2 text-body font-bold">{S.drill.label}</p>
      </div>
      </div>
      <div className="drill-grid grid grid-cols-1 max-[1099px]:mx-auto max-[1099px]:max-w-[560px] min-[1100px]:grid-cols-[minmax(0,1fr)_40px_minmax(0,1fr)_40px_minmax(0,1.12fr)]">
        {running && extraction ? (
          <PageStrip ref={top} extraction={extraction} preview={preview} active={lit} blocked={blocked} onFile={onFile} onRemove={clear} />
        ) : (
          <NumberedCard ref={top} n="01" title={S.drill.one}>
            <UploadCard reading={reading} preview={preview} extraction={extraction} active={lit} problem={problem} blocked={blocked} language={pageLang} onLanguage={setPageLang} onFile={onFile} onSample={onSample} onRemove={clear} />
          </NumberedCard>
        )}
        <Connector lit={Boolean(extraction)} />
        <NumberedCard n="02" title={S.drill.two} className="drill-rules">
          <RuleCards extraction={extraction} image={image} reading={reading} active={lit} playing={rule?.id ?? null} badge={badge} beat={slot} making={running || Boolean(blocked)} onActive={setActive} onMake={make} onAnother={clear} />
        </NumberedCard>
        <Connector lit={running} />
        <NumberedCard ref={stage} n="03" title={S.drill.three} className={running ? "drill-card min-[1100px]:col-span-5 min-[1100px]:mt-4" : undefined}>
          {running ? (
            <div className="drill-stage grid justify-items-center gap-3.5">
              <div className="ds-title flex w-full min-w-0 items-center gap-2">
                <InlineRename value={projectName ?? brief?.title ?? ""} onSave={(n) => engine.rename(n)} className="flex-1">
                  <p className="min-w-0 truncate text-body font-bold">{projectName ?? brief?.title ?? S.drill.title}</p>
                </InlineRename>
                <IntrosToggle />
                <ScreenSwitcher />
              </div>
              <div className="ds-step w-full">
                <Stepper compact />
              </div>
              {rule && extraction && (
                <p data-testid="drill-now" className="ds-pill w-full rounded-btn border border-line bg-surface-2 px-3 py-2 text-center text-meta font-bold">
                  {where}
                </p>
              )}
              <Stage onSource={src.show} onFresh={clear} fit={fit} />
              <div className={cx("ds-time w-full transition-opacity duration-300", isAsking(phase) && "opacity-30 focus-within:opacity-100 hover:opacity-100")}>
                <Timeline compact={fit} />
              </div>
              <div className="ds-queue w-full border-t border-line pt-3.5">
                <DrawingQueue compact />
              </div>
            </div>
          ) : (
            <div className="mx-auto grid aspect-[9/16] w-full max-w-[clamp(180px,calc((100dvh-300px)*0.5625),300px)] place-items-center rounded-stage border-2 border-dashed border-line-strong bg-surface-2 p-6 text-center">
              <p className="text-body text-text-2">{S.drill.waitingStage}</p>
            </div>
          )}
        </NumberedCard>
      </div>
      {setting && extraction && (
        <ProjectSetup
          kind="drill"
          onCancel={() => setSetting(false)}
          onStart={(setup) => {
            setSetting(false);
            void engine.player.unlock();
            void engine.submitRules(extraction, setup);
          }}
        />
      )}
      {extraction && sampleServer && <span className="sr-only">{S.drill.sampleNote}</span>}
      {running && extraction && <SourceDrawer open={src.open} onOpenChange={src.change} source={extraction} image={image} rule={rule} />}
    </div>
  );
}
