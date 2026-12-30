"use client";
import { ChevronLeft, ChevronRight, Info, Languages } from "lucide-react";
import { useState } from "react";
import { isWide, ratioOf } from "@/lib/format";
import { useDocumentTitle } from "@/lib/hooks/useDocumentTitle";
import { useMedia } from "@/lib/hooks/useMedia";
import { engine, useApp } from "@/lib/state/engine";
import { isAsking, titleOf } from "@/lib/state/machine";
import { PlayerBadges } from "../coop/CoOp";
import { CompanionBar } from "../companion/CompanionBar";
import { SavedStoryActions, WrapCard } from "../wrap/Wrap";
import { LANGUAGE_NAMES, S } from "@/lib/strings";
import { cx, IconButton } from "../common/Button";
import { LanguagePicker } from "../common/LanguagePicker";
import { ReelButton } from "../reel/ReelButton";
import { InlineRename } from "../common/Rename";
import { ScreenSwitcher } from "../setup/ScreenSwitcher";
import { Sheet } from "../common/Sheet";
import { SourceDrawer } from "../drill/SourceDrawer";
import { AppLink } from "../shell/AppLink";
import { StatePill } from "../shell/TopNav";
import { CastRow } from "./CastRow";
import { DrawingQueue } from "./DrawingQueue";
import { ExportCard } from "./ExportCard";
import { Stage } from "./Stage";
import { Stepper } from "./Stepper";
import { StoryInfo } from "./StoryInfo";
import { Timeline } from "./Timeline";
import { TranscriptCard } from "./TranscriptCard";
import { STUDIO } from "@/lib/routes";

function Details({ onJump }: { onJump?: () => void }) {
  const { story, origin, phase } = useApp();
  return (
    <div className="grid gap-3.5">
      <div className="card p-4">
        <DrawingQueue />
      </div>
      <div className="card p-4">
        <ExportCard />
        {/* A showcase can be made into a reel without watching it through. */}
        {origin === "showcase" && phase !== "done" && <ReelButton className="mt-2" />}
      </div>
      <WrapCard />
      <div className="card p-4">
        <CastRow />
      </div>
      <div className="card p-4">
        <StoryInfo />
      </div>
      <div className="card overflow-hidden">
        <TranscriptCard key={story?.id} onJump={onJump} />
      </div>
    </div>
  );
}

/** The rule behind the scene on stage. Drills only. */
export function useSceneRule() {
  const { mode, source, scenes, slotScene, slot, phase, activeLine } = useApp();
  if (mode !== "drill" || !source || phase === "home") return undefined;
  const scene = scenes[slotScene[slot] ?? ""];
  // A scene can read several rules: follow the line being spoken.
  const id = scene?.lines.find((l) => l.id === activeLine)?.sourcePath ?? scene?.sourcePath;
  return source.rules.find((r) => r.id === id);
}

export function useSource() {
  const [open, setOpen] = useState(false);
  const [resume, setResume] = useState(false);
  const show = () => {
    const s = engine.get();
    const stop = engine.canPause && !s.paused;
    if (stop) engine.togglePlay();
    setResume(stop);
    setOpen(true);
  };
  const change = (next: boolean) => {
    setOpen(next);
    if (!next && resume && engine.get().paused) engine.togglePlay();
  };
  return { open, show, change };
}

/** The full stage page: live stories, showcases and replays all look like this. */
export function StageScreen() {
  const { phase, brief, language, mode, source, translating, projectName, aspect } = useApp();
  const title = titleOf({ projectName, brief });
  useDocumentTitle(title);
  // The strip and notes below the stage are as wide as the picture above them.
  const under = isWide(aspect) ? (ratioOf(aspect) > 1.2 ? "max-w-[880px]" : "max-w-[620px]") : "max-w-[480px]";
  const wide = useMedia("(min-width: 1024px)");
  const [panel, setPanel] = useState(true);
  const [sheet, setSheet] = useState(false);
  const slot = useApp().slot;
  const rule = useSceneRule();
  const src = useSource();
  const drill = mode === "drill" && source !== null;
  const dim = cx("transition-opacity duration-300", isAsking(phase) && "opacity-30 focus-within:opacity-100 hover:opacity-100");
  const canSwitch = engine.canSwitch;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-bg/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="flex h-14 items-center gap-1 px-2 md:px-4 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:gap-4">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <AppLink href={STUDIO} className="press flex h-11 shrink-0 items-center gap-1 rounded-btn pl-1.5 pr-2.5 text-body font-semibold text-text-2 hover:bg-surface-2 hover:text-text">
              <ChevronLeft size={20} strokeWidth={1.75} aria-hidden />
              {S.nav.back}
            </AppLink>
            {title ? (
              <InlineRename value={title} onSave={(n) => engine.rename(n)} className="flex-1">
                <h1 lang={projectName ? undefined : (language ?? undefined)} dir="auto" title={title} className="min-w-0 truncate text-[16px] font-bold">
                  {title}
                </h1>
              </InlineRename>
            ) : (
              <h1 className="min-w-0 truncate text-[16px] font-bold">{S.nav.newStory}</h1>
            )}
          </div>
          <div className="max-lg:hidden">
            <Stepper />
          </div>
          <div className="flex items-center justify-end gap-1">
            <StatePill compact />
            <ScreenSwitcher />
            <LanguagePicker>
              <button
                type="button"
                disabled={!canSwitch}
                title={canSwitch || !engine.canReplay || translating ? S.tools.language : S.tools.oneLanguage}
                className="press flex h-11 items-center gap-2 rounded-btn px-2.5 text-body font-semibold text-text-2 hover:bg-surface-2 hover:text-text disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Languages size={20} strokeWidth={1.75} aria-hidden />
                <span className="sr-only">{S.tools.language}: </span>
                <span lang={language ?? undefined} className="max-sm:sr-only">
                  {language ? LANGUAGE_NAMES[language].native : S.tools.language}
                </span>
              </button>
            </LanguagePicker>
            <button
              type="button"
              aria-expanded={wide ? panel : sheet}
              onClick={() => {
                if (!wide) return setSheet(true);
                if (!panel) return setPanel(true);
                document.getElementById("about")?.scrollIntoView({ block: "center", behavior: engine.reduced ? "auto" : "smooth" });
              }}
              className="press flex h-11 items-center gap-2 rounded-btn px-2.5 text-body font-semibold text-text-2 hover:bg-surface-2 hover:text-text"
            >
              <Info size={20} strokeWidth={1.75} aria-hidden />
              <span className="max-sm:sr-only">{S.tools.about}</span>
            </button>
          </div>
        </div>
        <PlayerBadges />
        <div className="px-4 pb-2.5 md:hidden">
          <Stepper compact />
        </div>
        <div className="hidden justify-center pb-2 md:flex lg:hidden">
          <Stepper />
        </div>
      </header>

      <div className="flex flex-1">
        <div className="flex min-w-0 flex-1 flex-col items-center gap-3 overflow-x-clip px-4 pb-6 pt-3 md:pb-4">
          <Stage onSource={drill ? src.show : undefined} />
          {phase !== "done" && <CompanionBar className={cx("w-full", under)} />}
          <div className={cx("w-full", under, dim)}>
            <Timeline />
          </div>
          {!wide && <SavedStoryActions />}
          {drill && (
            <div className={cx("grid w-full justify-items-center gap-2 text-center", under, dim)}>
              {rule && source && (
                <p role="status" className="w-full rounded-btn border border-focus bg-surface-1 px-4 py-2 text-body">
                  <span className="font-bold text-focus">
                    {slot.startsWith("ending") ? S.drill.ruleAnswered : slot === "question" ? S.drill.ruleAsked : S.drill.ruleNow} {source.rules.indexOf(rule) + 1}:
                  </span>{" "}
                  <span lang="en">{rule.text}</span>
                </p>
              )}
              <p className="text-body font-bold">{S.drill.label}</p>
            </div>
          )}
        </div>
        {wide && (
          <aside aria-label={S.panel.title} className={cx("sticky top-14 h-[calc(100dvh-56px)] shrink-0 border-l border-line bg-sidebar", panel ? (isWide(aspect) ? "w-[280px] 2xl:w-[320px]" : "w-[320px]") : "w-14")}>
            <div className={cx("flex h-14 items-center px-1.5", panel ? "justify-between pl-4" : "justify-center")}>
              {panel && <h2 className="text-body font-bold">{S.panel.title}</h2>}
              <IconButton label={panel ? S.panel.hide : S.panel.show} side="left" aria-expanded={panel} onClick={() => setPanel(!panel)}>
                {panel ? <ChevronRight size={20} strokeWidth={1.75} aria-hidden /> : <ChevronLeft size={20} strokeWidth={1.75} aria-hidden />}
              </IconButton>
            </div>
            {panel && (
              <div className={cx("no-bar h-[calc(100%-56px)] overflow-y-auto px-3.5 pb-4", dim)}>
                <Details />
              </div>
            )}
          </aside>
        )}
      </div>
      {!wide && (
        <Sheet open={sheet} onOpenChange={setSheet} title={S.panel.title}>
          <Details onJump={() => setSheet(false)} />
        </Sheet>
      )}
      {drill && source && <SourceDrawer open={src.open} onOpenChange={src.change} source={source} rule={rule} />}
    </div>
  );
}
