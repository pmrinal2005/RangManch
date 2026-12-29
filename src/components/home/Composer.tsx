"use client";
import * as Popover from "@radix-ui/react-popover";
import * as Tabs from "@radix-ui/react-tabs";
import { ArrowRight, Clapperboard, FileUp, Keyboard, Mic, Plus, ShieldCheck, WifiOff, X, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type DragEvent, type RefObject } from "react";
import { setDriftSignal } from "@/lib/drift/signals";
import { useRecorder } from "@/lib/hooks/useRecorder";
import { engine, useApp } from "@/lib/state/engine";
import { onComposerAsk } from "@/lib/state/ui";
import { S } from "@/lib/strings";
import { ACCEPTED_TYPES, MAX_PAGE_BYTES } from "@/lib/upload";
import { Button, buttonStyle, cx, IconButton } from "../common/Button";
import { ProjectSetup } from "../setup/ProjectSetup";
import { AppLink } from "../shell/AppLink";
import { ComposerBorder } from "./ComposerBorder";
import { MicButton } from "./MicButton";
import { Waveform } from "./Waveform";

type TabId = "speak" | "type" | "drill";
const MAX_TEXT = 500;
const TABS: [TabId, string, LucideIcon][] = [
  ["speak", S.composer.speak, Mic],
  ["type", S.composer.type, Keyboard],
  ["drill", S.composer.drill, ShieldCheck],
];

export function Composer({ root }: { root: RefObject<HTMLDivElement | null> }) {
  const { phase, composerNote, exhausted, online, draft } = useApp();
  const router = useRouter();
  const [tab, setTab] = useState<TabId>("speak");
  const [text, setText] = useState("");
  const [idea, setIdea] = useState<string | null>(null);
  const [starters, setStarters] = useState(false);
  const [shake, setShake] = useState(0);
  // What was said or typed, waiting for Project Setup.
  const [pending, setPending] = useState<Parameters<typeof engine.submitIdea>[0] | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const busy = phase === "briefing";
  const blocked = !online ? S.composer.offline : exhausted ? S.composer.usedUp : null;

  const rec = useRecorder({
    audio: (audio) => setPending({ audio, hint: idea ?? undefined }),
    empty: () => {
      setShake((n) => n + 1);
      engine.cancelInput(S.composer.empty);
    },
    denied: () => {
      engine.micOff();
      setTab("type");
      setTimeout(() => area.current?.focus(), 60);
    },
    cancelled: () => engine.cancelInput(),
  });
  const { reset } = rec;

  // The background letters gather while the mic is open, and calm down on the drill tab.
  useEffect(() => {
    setDriftSignal({ listening: rec.state === "recording", drillTab: tab === "drill" });
    return () => setDriftSignal({ listening: false, drillTab: false });
  }, [rec.state, tab]);

  useEffect(
    () =>
      onComposerAsk((ask) => {
        // One frame later the right tab is on the page and can take focus.
        setTab(ask.kind === "mic" ? "speak" : "type");
        if (ask.kind === "type") setText(ask.text.slice(0, MAX_TEXT));
        setTimeout(() => {
          const el = ask.kind === "mic" ? document.getElementById("mic") : area.current;
          root.current?.scrollIntoView({ block: "center", behavior: engine.reduced ? "auto" : "smooth" });
          el?.focus({ preventScroll: true });
        }, 60);
      }),
    [root],
  );
  useEffect(() => {
    // Cancelled while the idea was being understood: the mic is ready again.
    if (phase === "home" || phase === "typing") reset();
  }, [phase, reset]);

  // A story that did not finish puts the words back in the box, so "Create" can be pressed again.
  const restored = useRef<string | null>(null);
  useEffect(() => {
    if (!draft) {
      restored.current = null;
      return;
    }
    if (restored.current === draft || text) return;
    restored.current = draft;
    setText(draft);
    setTab("type");
  }, [draft, text]);

  const choose = (next: string) => {
    if (rec.state === "recording") rec.cancel();
    engine.clearNote();
    setTab(next as TabId);
    if (next === "type") engine.startTyping();
    else engine.cancelInput();
  };
  const press = () => {
    if (rec.state === "recording") return rec.stop();
    if (engine.beginRecording()) void rec.start();
  };
  const send = () => {
    const words = text.trim();
    if (!words || blocked || busy) return;
    engine.startTyping();
    setPending({ text: words });
  };
  const recording = rec.state === "recording";
  const label = busy ? S.status.understanding : rec.state === "requesting" ? S.composer.asking : recording ? S.composer.stop : S.composer.tap;

  return (
    <div ref={root} id="composer" className="relative z-10 mx-auto w-full max-w-[920px]">
      {pending && (
        <ProjectSetup
          kind="story"
          onStart={(setup) => {
            setPending(null);
            void engine.player.unlock();
            void engine.submitIdea(pending, setup);
          }}
          onCancel={() => {
            setPending(null);
            // Typed words stay in the box.
            if ("audio" in pending) {
              engine.cancelInput();
              reset();
            }
          }}
        />
      )}
      <motion.div layoutId="composer" aria-hidden className="absolute inset-0 bg-surface-1 shadow-float" style={{ borderRadius: 24 }} />
      <Tabs.Root value={tab} onValueChange={choose} aria-label={S.composer.label} className="relative overflow-hidden rounded-stage border border-line bg-surface-1">
        <Tabs.List aria-label={S.composer.label} className="composer-tabs flex bg-black/35 px-2 pt-1.5">
          {TABS.map(([id, name, Icon], i) => (
            <Tabs.Trigger
              key={id}
              value={id}
              disabled={busy}
              className={cx(
                "group relative isolate flex min-h-12 flex-1 items-center justify-center gap-2 rounded-t-card px-2 text-meta font-semibold text-text-2 transition-colors duration-150 hover:text-text focus-visible:-outline-offset-4 disabled:cursor-not-allowed disabled:opacity-60 md:gap-2.5 md:text-[18px]",
                "data-[state=active]:text-text",
                // Little inverse corners, so the active tab flows into the body.
                "before:pointer-events-none before:absolute before:-left-3 before:bottom-0 before:size-3 before:opacity-0 before:[background:radial-gradient(circle_at_0_0,transparent_12px,var(--surface-1)_12.5px)] data-[state=active]:before:opacity-100",
                "after:pointer-events-none after:absolute after:-right-3 after:bottom-0 after:size-3 after:opacity-0 after:[background:radial-gradient(circle_at_100%_0,transparent_12px,var(--surface-1)_12.5px)] data-[state=active]:after:opacity-100",
                // The end tabs run straight into the card's own edge, so they need no join there.
                i === 0 && "before:hidden",
                i === TABS.length - 1 && "after:hidden",
              )}
            >
              {/* The selected tab's fill rises to the card's edge. It sits behind the label, so nothing moves. */}
              <span
                aria-hidden
                className={cx(
                  "pointer-events-none absolute -top-1.5 bottom-0 -z-10 hidden bg-surface-1 group-data-[state=active]:block",
                  i === 0 ? "-left-2" : "left-0 rounded-tl-[15px]",
                  i === TABS.length - 1 ? "-right-2" : "right-0 rounded-tr-[15px]",
                )}
              />
              <Icon strokeWidth={1.75} aria-hidden className="size-5 max-[350px]:hidden md:size-[22px]" />
              <span className="whitespace-nowrap">{name}</span>
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        {/* The three bodies share one height, so nothing below ever jumps. */}
        <div className="grid min-h-[272px] md:min-h-[236px]">
          <Tabs.Content value="speak" className="flex flex-col px-4 pb-3 pt-3 outline-none md:px-5" tabIndex={-1}>
            <div className="grid min-h-12 place-items-center text-center">
              {!idea && <p className="text-[18px] font-semibold leading-7 md:text-[22px]">{S.composer.line}</p>}
              {idea && (
                <p className="inline-flex max-w-full items-center gap-1 rounded-btn bg-surface-2 py-0.5 pl-3 text-left text-body">
                  <span className="min-w-0">
                    <span className="block text-tiny text-text-2">{S.composer.readAloud}</span>
                    <span className="block font-bold">{idea}</span>
                  </span>
                  <IconButton label={S.composer.unpin} onClick={() => setIdea(null)}>
                    <X size={16} strokeWidth={2} aria-hidden />
                  </IconButton>
                </p>
              )}
            </div>
            <div className="grid flex-1 content-center justify-items-center py-2">
              <Waveform large height={72} mode={recording ? "live" : busy ? "flat" : "idle"} levels={rec.levels}>
                <MicButton id="mic" size={96} state={busy ? "processing" : rec.state} secondsLeft={rec.secondsLeft} disabled={Boolean(blocked)} shake={shake} label={label} onPress={press} />
              </Waveform>
            </div>
            {/* One row on wide screens. On phones the status takes its own line above. */}
            <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 md:min-h-12 md:grid-cols-[minmax(11rem,1fr)_auto_minmax(11rem,1fr)]">
              <p role="status" className="col-span-2 min-h-7 text-center text-[17px] font-bold leading-7 md:col-span-1 md:col-start-2 md:row-start-1 md:text-[18px]">
                {blocked ?? (composerNote && !recording && !busy ? composerNote : label)}
              </p>
              <Popover.Root open={starters} onOpenChange={setStarters}>
                <Popover.Trigger asChild>
                  <button type="button" disabled={busy || recording || Boolean(blocked)} className="press group col-start-1 row-start-2 flex min-h-11 items-center gap-2.5 justify-self-start whitespace-nowrap rounded-full pr-3 text-body font-semibold md:row-start-1 md:text-[17px] text-text-2 hover:text-text disabled:opacity-40">
                    <span className="grid size-11 place-items-center rounded-full border border-line-strong bg-surface-2 text-text md:size-12">
                      <Plus size={22} strokeWidth={1.75} aria-hidden />
                    </span>
                    {S.composer.ideas}
                  </button>
                </Popover.Trigger>
                <Popover.Portal>
                  <Popover.Content align="start" sideOffset={8} collisionPadding={16} aria-label={S.composer.ideas} className="pop z-40 w-[min(320px,calc(100vw-32px))] rounded-card border border-line-strong bg-overlay p-2 text-text shadow-float outline-none">
                    <p className="px-3 pb-1 pt-2 text-meta text-text-2">{S.composer.ideasHint}</p>
                    {S.starters.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => {
                          setIdea(s);
                          setStarters(false);
                        }}
                        className="press flex min-h-11 w-full items-center rounded-btn px-3 text-left text-body font-semibold hover:bg-surface-2"
                      >
                        {s}
                      </button>
                    ))}
                  </Popover.Content>
                </Popover.Portal>
              </Popover.Root>
              {(recording || busy) && (
                <button type="button" onClick={() => (recording ? rec.cancel() : engine.cancelStory())} className="press col-start-2 row-start-2 min-h-11 justify-self-end rounded-btn px-3 text-body font-semibold text-text-2 md:col-start-3 md:row-start-1 md:text-[17px] underline underline-offset-4 hover:text-text">
                  {S.cancel}
                </button>
              )}
            </div>
          </Tabs.Content>

          <Tabs.Content value="type" className="flex flex-col px-4 pb-3 pt-3 outline-none md:px-5" tabIndex={-1}>
            <label htmlFor="idea" className="sr-only">
              {S.composer.typeLabel}
            </label>
            {(blocked || composerNote) && (
              <p role="status" className="mb-2 text-[17px] font-semibold">
                {blocked ?? composerNote}
              </p>
            )}
            <textarea
              id="idea"
              ref={area}
              value={text}
              maxLength={MAX_TEXT}
              disabled={busy || Boolean(blocked)}
              placeholder={S.composer.placeholder}
              onFocus={() => engine.startTyping()}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  send();
                }
              }}
              className="min-h-28 w-full flex-1 resize-none rounded-btn border border-line bg-surface-2 p-4 text-[18px] leading-7 text-text outline-none md:text-[20px] placeholder:text-text-2 focus:border-focus disabled:opacity-50"
            />
            <div className="mt-2.5 flex min-h-12 items-center justify-between gap-3">
              <p className="text-meta text-text-2 md:text-body">
                <span aria-label={`${text.length} of ${MAX_TEXT} characters`}>
                  {text.length} / {MAX_TEXT}
                </span>
                <span className="ml-3 max-md:hidden">{S.composer.shortcut}</span>
              </p>
              {busy ? (
                <span className="flex items-center gap-2">
                  <span role="status" className="relative overflow-hidden rounded-btn bg-surface-2 px-4 py-2.5 text-body font-semibold">
                    <span aria-hidden className="travel absolute inset-y-0 left-0 w-1/3 bg-linear-to-r from-transparent via-accent/40 to-transparent" />
                    <span className="relative">{S.status.understanding}</span>
                  </span>
                  <Button look="quiet" onClick={() => engine.cancelStory()}>
                    {S.cancel}
                  </Button>
                </span>
              ) : (
                <Button look="primary" disabled={!text.trim() || Boolean(blocked)} onClick={send} className="!min-h-12 min-w-28 !text-[17px]">
                  {S.composer.create}
                </Button>
              )}
            </div>
          </Tabs.Content>

          <Tabs.Content value="drill" className="flex flex-col px-4 pb-3 pt-3 outline-none md:px-5" tabIndex={-1}>
            <DrillDrop blocked={blocked} onPage={(file) => {
              engine.holdPage(file);
              router.push("/drill");
            }} />
          </Tabs.Content>
        </div>
      </Tabs.Root>
      <ComposerBorder tab={TABS.findIndex(([id]) => id === tab)} listening={recording} levels={rec.levels} />
      {blocked && (
        <p className="sr-only" role="status">
          {exhausted ? <Clapperboard size={16} aria-hidden /> : <WifiOff size={16} aria-hidden />} {blocked}
        </p>
      )}
    </div>
  );
}

function DrillDrop({ blocked, onPage }: { blocked: string | null; onPage: (file: File) => void }) {
  const [over, setOver] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const take = (file: File | undefined) => {
    if (!file || blocked) return;
    if (!ACCEPTED_TYPES.includes(file.type)) return setProblem(S.drill.wrongType);
    if (file.size > MAX_PAGE_BYTES) return setProblem(S.drill.tooBig);
    setProblem(null);
    onPage(file);
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    take(e.dataTransfer.files[0]);
  };
  return (
    <>
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        className={cx(
          "grid flex-1 content-center justify-items-center gap-1.5 rounded-card border-2 border-dashed p-3 text-center transition-colors duration-150 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus",
          blocked ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:border-text-2",
          over ? "border-focus bg-surface-2" : "border-line-strong",
        )}
      >
        <span className="grid size-13 place-items-center rounded-btn bg-surface-2 text-accent">
          <FileUp size={26} strokeWidth={1.75} aria-hidden />
        </span>
        <span className="text-[18px] font-bold leading-7 md:text-[22px]">{S.composer.upload}</span>
        <span role={problem || blocked ? "alert" : undefined} className={cx("text-body", problem ? "font-semibold text-danger" : "text-text-2")}>
          {blocked ?? problem ?? S.composer.types}
        </span>
        <input
          type="file"
          accept={ACCEPTED_TYPES.join(",")}
          disabled={Boolean(blocked)}
          className="sr-only"
          onChange={(e) => {
            take(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </label>
      <div className="mt-2.5 flex min-h-12 flex-wrap items-center justify-between gap-x-3">
        <p className="text-body font-semibold text-text-2 md:text-[17px]">{S.drill.label}</p>
        <AppLink href="/drill" prefetch className={buttonStyle("quiet", "-mx-2 !px-2 md:!text-[17px]")}>
          {S.composer.openDrill}
          <ArrowRight size={16} strokeWidth={1.75} aria-hidden />
        </AppLink>
      </div>
    </>
  );
}
