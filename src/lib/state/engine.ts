import { useSyncExternalStore } from "react";
import { STUDIO } from "../routes";
import { showcaseAssets, showcaseIn, type Showcase } from "@/fixtures/showcases";
import { SAMPLE_PAGE } from "@/fixtures/stories";
import { ApiError, call, delay, within } from "../api";
import { speakCloned, voiceProblem } from "../voices/api";
import { myVoices } from "../voices/store";
import { StagePlayer, type Clip } from "../audio/player";
import type { ExportSnapshot } from "../export/model";
import {
  LANG_CODES,
  AnswerResponse,
  AssetResponse,
  BackdropResponse,
  BriefResponse,
  ChapterResponse,
  checkAssetRefs,
  checkSceneRefs,
  checkStoryRefs,
  ClefResponse,
  ScenesResponse,
  SLOTS,
  SpineResponse,
  StatusResponse,
  TranslateResponse,
  TtsResponse,
  type Answer,
  type Extraction,
  type Lang,
  type Painting,
  type Scene,
  type Slot,
  type Story,
  type Verdict,
} from "../contracts";
import { HeardResponse, TwistResponse, type Asset } from "../contracts";
import { Ambience } from "../audio/ambience";
import { restoreSession, sessionOf } from "../api";
import { verdictOfStep } from "../story/branch";
import { MAX_PAINTINGS, samePlace } from "../story/setting";
import { doodleEntity, placeDoodle, withDoodle } from "../story/doodle";
import { WORDS } from "../story/words";
import { cameraFor, moodOf } from "../story/mood";
import { isFixtureId } from "@/fixtures/stories";
import { LASTING } from "../render/lasting";
import { forkOf, NO_JOURNEY, ratingOf, turnOf, type ChoiceKind, type Coop, type Decision, type Journey, type Rating } from "./journey";
import { cleanName, FRAMES, rememberAspect, type AspectId, type Length } from "../format";
import { loadStageFont, stageFont } from "../fonts";
import { CAPTION_SIZE, drawAssetSquare } from "../render/draw";
import { clearLayoutCache } from "../render/layout";
import { drawWide } from "../render/poster";
import { isDrawable, prepareAsset, SKETCH_MS, type AssetMap, type PreparedAsset } from "../render/sketch";
import { getApiKey } from "../storage/apiKey";
import { loadRecent, saveRecent, saveShowcaseName, showcaseName, updateRecent, type RecentRecord } from "../storage/recents";
import { CAPTION_SCALE, settings } from "../storage/settings";
import { S } from "../strings";
import {
  IDLE_SLOTS,
  initialState,
  isLoading,
  reducer,
  titleOf,
  type Chapter,
  type Action,
  type AppState,
  type AssetStatus,
  type DialogId,
  type FlowEvent,
  type Origin,
  type SlotStatus,
} from "./machine";
import { exportBlock, heardKey } from "./transcript";
import { decorate, introsOn, isLead, leadId, saveIntros, type Lead } from "../companion/banter";
import { sayBytes } from "../companion/api";
import { isWoven, weave, type Change } from "../companion/weave";
import { whispers } from "../companion/whispers";
import { z } from "zod";
import { buildTimeline, lineAt, nextGap, PRESENT, stillTimeline, type Timeline } from "./timeline";

const HERO_DEADLINE = 10_000;
/** The most the opening waits for its painted backdrop before showing the preset. */
const PAINT_WAIT = 5_000;
/** How long the composer says "Understanding your idea" before it grows into the stage. */
const HANDOFF_MS = 480;
const NEW_STORY = "/story/new";
const MAIN_SLOTS = ["scene-1", "scene-2", "scene-3", "question"] as const;
const ENDING_SLOTS = ["ending-1", "ending-2"] as const;
const other = (v: Verdict): Verdict => (v === "safe" ? "unsafe" : "safe");

const PRELUDE_SCENE: Scene = { id: "prelude", slot: "scene-1", backdrop: "stage", place: [], lines: [], noConsequence: false };
const EMPTY_STORY: Story = {
  id: "empty",
  mode: "open",
  language: "en",
  title: " ",
  brief: " ",
  palette: { primary: "#9B82FF", secondary: "#F5B942", accent: "#FF8A3D", sky: "#1A141F", ground: "#4A3040", ink: "#241A2B", light: "#FFF8EA" },
  entities: [{ id: "none", name: "-", nameLocal: "-", assetId: "none", hero: false }],
  question: { asker: "none", lineId: "q", text: "-", reaskId: "re", reask: "-", safeLabel: "-", unsafeLabel: "-" },
};

interface Version {
  story: Story;
  scenes: Record<string, Scene>;
  /** Longer stories: each chapter's story in this language. */
  chapters?: Story[];
}

/** What the Project Setup screen decides. */
export interface Setup {
  name: string;
  aspect: AspectId;
  length: Length;
  coop?: Coop | null;
}

/** The road taken: one step per chapter that has been answered. */
const codeOf = (book: Chapter[]) => book.map((c) => c.step ?? c.verdict?.[0] ?? "").join("");
const uniqueById = <T extends { id: string }>(list: T[]) => list.filter((e, i) => list.findIndex((o) => o.id === e.id) === i);

/** Everything a comic strip needs, in story order. */
export interface ComicData {
  title: string;
  mode: AppState["mode"];
  coop: Coop | null;
  chapters: { story: Story; scenes: Scene[]; turn?: Decision }[];
  assets: AssetMap;
}

/** A finished story: a showcase, or one saved on this device. It never calls the server. */
interface StillSource {
  endings: (verdict: Verdict, lang: Lang) => Scene[];
  audio: (lineId: string, lang: Lang) => Promise<ArrayBuffer | null>;
  /** Null when the story only exists in one language. */
  translate: ((lang: Lang) => Version) | null;
  /** A saved live story may still grow new branches. */
  grow?: boolean;
}

interface SpokenLine {
  id: string;
  text: string;
  who: string;
}

export class StoryEngine {
  private state: AppState = initialState;
  private listeners = new Set<() => void>();
  readonly player = new StagePlayer();
  private ambience = new Ambience();
  /** The mic is open: ambient sound stays out of the recording. */
  private hushed = false;
  /** Every chapter reached, by road, so any fork can be revisited. */
  private shelf = new Map<string, Chapter>();
  /** Scenes this device added a drawing to, by new id. */
  private localDoodles = new Map<string, { baseId: string; asset: Asset; name: string; say: boolean }>();
  private pendingDoodle: { asset: Asset; name: string } | null = null;
  private savedAudio: Record<string, ArrayBuffer> = {};
  private savedRoad = "";
  private grew = false;
  private chooseAt = false;

  /** Read by the canvas on every frame. Not part of React state. */
  assets: AssetMap = {};
  timeline: Timeline = this.prelude();

  private session = new AbortController();
  private navigate: (href: string, replace?: boolean) => void = () => undefined;
  /** The page this story belongs to. Leaving that page ends the story. */
  private home: string | null = null;
  private pushTimer: ReturnType<typeof setTimeout> | undefined;
  private clips = new Map<string, Clip | null>();
  private raw = new Map<string, Promise<ArrayBuffer | null>>();
  private versions = new Map<Lang, Version>();
  /** Ending scene ids by chapter code and verdict. */
  private endings: Partial<Record<string, [string, string]>> = {};
  private seen = new Set<string>();
  private lateRepairs = new Map<string, PreparedAsset>();
  /** One entry per distinct location asked for in this story, with every wording that means it. */
  private places: { text: string; keys: Set<string>; job: Promise<void>; painting?: Painting }[] = [];
  /** Locations already shown with a preset, so their painting can fade in. */
  private shownBare = new Set<string>();
  private still: StillSource | null = null;
  private lastLine: string | null = null;
  /** Scene requests still on their way. A language switch waits for them. */
  private pendingScenes = 0;
  private advanced = true;
  private waitingFor: Slot | null = null;
  private startedAt = 0;
  private soundLogged = true;
  private toastId = 0;
  private savedId: string | null = null;
  private stageWidth = 360;
  /** The last request, kept in memory only, so "Try again" can resend it. */
  private lastTry: (() => void) | null = null;
  /** A page picked on Home, on its way to the drill. In memory only. */
  private pendingPage: File | null = null;
  private dialogPaused = false;
  /** True once a story the server could not continue has been started again. */
  private relaunched = false;
  /** Said once per showcase: some lines are being spoken live rather than played. */
  private liveNote = false;

  /** Line id -> who says it, so a custom voice can be matched to its lines. */
  private speakers = new Map<string, string>();
  /** Recent failures per cloned voice: after two, stop asking until the choice changes. */
  private cloneFails = new Map<string, number>();
  private toldFallback = false;
  private voiceChoice = "";
  private revoiceRun = 0;
  /** The voice changed while paused: the scene starts again on resume. */
  private restartOnResume = false;

  /** Goes up with every new run, so companion memory never leaks between stories. */
  run = 0;
  /** Safety Drill character intros that passed the checks, by rule id. */
  private leads = new Map<string, Lead>();
  private leadJob: Promise<void> | null = null;
  intros = true;
  /** The beat being rewritten for a whisper. The stage holds if it gets there first. */
  private weaving: { slot: Slot; sig: string } | null = null;
  /** Woven scene id -> the scene it came from and the cues it acts on. */
  private woven = new Map<string, { from: string; sig: string; acted: { who: string; cue: string; nod: string }[] }>();
  private weaveSeq = 0;
  /** A request that failed is not retried until the cue (or the beat) changes. */
  private weaveFailed = "";

  /* ---------- store ---------- */

  get = () => this.state;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  private dispatch(action: Action): boolean {
    let next = reducer(this.state, action);
    if (next === this.state) return false;
    // Scenes arriving again (a language switch, a revisit) keep their painted backdrops.
    if (next.scenes !== this.state.scenes) next = { ...next, scenes: this.withIntros(this.painted(next.scenes), next) };
    this.state = next;
    this.listeners.forEach((l) => l());
    return true;
  }
  private patch(patch: Partial<AppState>) {
    this.dispatch({ type: "PATCH", patch });
  }
  private flow(type: FlowEvent, patch?: Partial<AppState>) {
    return this.dispatch({ type, patch });
  }

  get reduced(): boolean {
    return settings.get().reduceMotion || (typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  }
  get story(): Story {
    return this.state.story ?? EMPTY_STORY;
  }

  /* ---------- boot ---------- */

  boot(navigate: (href: string, replace?: boolean) => void): () => void {
    this.navigate = navigate;
    const online = () => this.patch({ online: navigator.onLine });
    const hidden = () => {
      if (document.hidden) this.ambience.set(this.player.shared(), null, false);
      if (document.hidden) this.player.pause();
      else if (!this.state.paused) this.player.resume();
    };
    const tapped = () => this.player.prime();
    const closing = (e: BeforeUnloadEvent) => {
      if (this.generating) e.preventDefault();
    };
    online();
    this.intros = introsOn();
    whispers.subscribe(() => this.weaveNext());
    this.applySettings();
    const unsettle = settings.subscribe(() => this.applySettings());
    window.addEventListener("online", online);
    window.addEventListener("offline", online);
    window.addEventListener("beforeunload", closing);
    document.addEventListener("visibilitychange", hidden);
    document.addEventListener("click", tapped, true);
    this.voiceChoice = this.choiceOfVoices();
    const unvoice = myVoices.subscribe(() => this.voicesChanged());
    const stop = new AbortController();
    void this.loadStatus(stop.signal);
    const badKey = () => this.toast("Sarvam rejected the API key. Use the key button on the home page to change it.", "error");
    window.addEventListener("rm:bad-key", badKey);
    return () => {
      stop.abort();
      unsettle();
      unvoice();
      window.removeEventListener("rm:bad-key", badKey);
      window.removeEventListener("online", online);
      window.removeEventListener("offline", online);
      window.removeEventListener("beforeunload", closing);
      document.removeEventListener("visibilitychange", hidden);
      document.removeEventListener("click", tapped, true);
    };
  }

  /** Called when the visitor adds or removes their own key. */
  refreshStatus() {
    return this.loadStatus(new AbortController().signal);
  }

  private async loadStatus(signal: AbortSignal) {
    try {
      const s = await call("status", {}, StatusResponse, { signal });
      this.patch({ remaining: s.remainingStories, perDay: s.storiesPerDay, products: s.products, sampleServer: s.sample, exhausted: s.remainingStories === 0 });
    } catch {
      // The home screen works without it. Limits are enforced by the server.
    }
  }

  private applySettings() {
    const s = settings.get();
    this.player.setMuted(!s.sound);
    this.patch({ muted: !s.sound, captions: s.captions });
    this.timeline = { ...this.timeline, ...this.look(), captions: this.timeline.question || this.timeline.prelude ? false : s.captions };
  }

  /** Reader choices that shape the picture but not the story. */
  private look(): Pick<Timeline, "captionSize" | "reduced" | "frame"> {
    const frame = FRAMES[this.state.aspect];
    const tall = frame.id === "9:16";
    // Never below 22 CSS pixels on the tall stage. Short, wide pictures on a phone have less room to give.
    const floor = tall ? 22 : Math.min(22, Math.max(13, this.stageWidth * 0.045));
    const readable = (floor * frame.w) / Math.max(200, this.stageWidth);
    const size = Math.max(CAPTION_SIZE, readable) * CAPTION_SCALE[settings.get().captionSize];
    return { captionSize: Math.min(tall ? 44 : Math.min(44, frame.h * 0.085), size), reduced: this.reduced, frame };
  }
  setStageWidth(cssWidth: number) {
    if (Math.abs(cssWidth - this.stageWidth) < 1) return;
    this.stageWidth = cssWidth;
    this.timeline = { ...this.timeline, ...this.look() };
  }

  /* ---------- moving between pages ---------- */

  /** Called on every route change. A story ends when its page is left. */
  routeChanged(path: string) {
    if (this.home && this.home !== path) this.reset();
  }

  /** True while leaving would throw away work in progress. */
  get generating(): boolean {
    const { origin, error, phase, slots } = this.state;
    if (origin !== "live" || error || phase === "home") return false;
    return this.state.writing || isLoading(phase) || Object.values(slots).includes("drawing");
  }

  /** Every link asks here first, so a story in progress is never lost by accident. */
  go(href: string) {
    if (this.generating) this.patch({ leaveTo: href });
    else this.navigate(href);
  }
  stay() {
    this.patch({ leaveTo: null });
  }
  leave() {
    const to = this.state.leaveTo ?? STUDIO;
    this.patch({ leaveTo: null });
    this.reset();
    this.navigate(to);
  }
  /** The Cancel button: stop everything and go home, no questions asked. */
  cancelStory() {
    const back = this.home === "/drill" ? null : STUDIO;
    this.reset();
    if (back && location.pathname !== back) this.navigate(back, true);
  }

  /** A dialog pauses the story behind it, and closing the dialog carries on. */
  openDialog(dialog: DialogId | null) {
    this.patch({ dialog });
    if (dialog && this.canPause && !this.state.paused && !this.state.needsTap) {
      this.togglePlay();
      this.dialogPaused = true;
    } else if (!dialog && this.dialogPaused) {
      this.dialogPaused = false;
      if (this.canPause && this.state.paused) this.togglePlay();
    }
  }
  setLaunch(launch: string | null) {
    if (launch !== this.state.launch) this.patch({ launch });
  }

  holdPage(file: File) {
    this.pendingPage = file;
  }
  takePage(): File | null {
    const file = this.pendingPage;
    this.pendingPage = null;
    return file;
  }

  /** Aborts every request, stops audio and clears the stage. */
  reset(note: string | null = null) {
    this.run++;
    this.leads.clear();
    this.leadJob = null;
    this.weaving = null;
    this.woven.clear();
    this.weaveFailed = "";
    whispers.reset();
    clearTimeout(this.pushTimer);
    this.session.abort();
    this.session = new AbortController();
    this.player.stop();
    this.assets = {};
    this.versions.clear();
    this.endings = {};
    this.seen.clear();
    this.lateRepairs.clear();
    this.places = [];
    this.shownBare.clear();
    this.clips.clear();
    this.waitingFor = null;
    this.still = null;
    this.savedId = null;
    this.dialogPaused = false;
    this.relaunched = false;
    this.liveNote = false;
    this.shelf.clear();
    this.localDoodles.clear();
    this.pendingDoodle = null;
    this.savedAudio = {};
    this.savedRoad = "";
    this.grew = false;
    this.chooseAt = false;
    this.hushed = false;
    this.ambience.set(this.player.shared(), null, false);
    this.advanced = true;
    this.lastLine = null;
    this.home = null;
    this.timeline = this.prelude();
    this.flow("RESET", { composerNote: note });
    this.speakers.clear();
    this.cloneFails.clear();
    this.toldFallback = false;
    this.restartOnResume = false;
    myVoices.clearCast();
    this.voiceChoice = this.choiceOfVoices();
  }
  private sendHome(note: string | null) {
    this.reset(note);
    if (location.pathname !== STUDIO) this.navigate(STUDIO, true);
  }

  toast(text: string, tone: "info" | "error" = "info", seconds?: number) {
    const id = ++this.toastId;
    const until = seconds ? Date.now() + seconds * 1000 : undefined;
    // Two at most. The older one gives way.
    this.patch({ toasts: [...this.state.toasts.filter((t) => t.text !== text).slice(-1), { id, text, tone, until }] });
    if (tone === "info") setTimeout(() => this.dismiss(id), (seconds ?? 5) * 1000);
  }
  dismiss(id: number) {
    if (this.state.toasts.some((t) => t.id === id)) this.patch({ toasts: this.state.toasts.filter((t) => t.id !== id) });
  }

  private api(path: string, body: Record<string, unknown> | FormData) {
    const signal = this.session.signal;
    const onBusy = (seconds: number) => this.toast("busy", "info", seconds);
    // Live generation takes longer than the sample routes did.
    return { path, body, opts: { signal, onBusy, timeoutMs: 58_000 } };
  }

  /* ---------- composer ---------- */

  beginRecording() {
    void this.player.unlock();
    return this.flow("TAP_MIC", { composerNote: null });
  }
  micOff() {
    this.flow("MIC_OFF", { composerNote: S.composer.denied });
  }
  startTyping() {
    if (this.state.phase === "home") this.flow("TYPE");
  }
  cancelInput(note: string | null = null) {
    this.flow("CANCEL", { composerNote: note });
  }
  clearNote() {
    if (this.state.composerNote) this.patch({ composerNote: null });
  }

  /* ---------- live story ---------- */

  async submitIdea(idea: { audio: Blob; hint?: string } | { text: string }, setup: Setup) {
    const chosen = { aspect: setup.aspect, length: setup.length, projectName: cleanName(setup.name) || null, coop: setup.coop ?? null };
    if (!this.flow("SEND", { origin: "live", mode: "open", error: false, composerNote: null, choiceOrder: this.shuffled(), launch: "composer", ...chosen })) return;
    // The words stay in the box until a story actually starts, so nothing typed is ever lost.
    if ("text" in idea) this.patch({ draft: idea.text });
    this.lastTry = () => void this.submitIdea(idea, setup);
    void this.player.unlock();
    this.home = NEW_STORY;
    this.openEmptyStage();
    // The request is already on its way. Only the change of scenery waits a moment.
    this.pushTimer = setTimeout(
      () => {
        if (location.pathname !== NEW_STORY) this.navigate(NEW_STORY);
      },
      this.reduced ? 0 : HANDOFF_MS,
    );
    const form = new FormData();
    form.set("mode", "open");
    form.set("aspect", setup.aspect);
    form.set("length", setup.length);
    if ("audio" in idea) {
      const ext = idea.audio.type.includes("mp4") ? "m4a" : idea.audio.type.includes("ogg") ? "ogg" : "webm";
      form.set("audio", idea.audio, `idea.${ext}`);
      if (idea.hint) form.set("hint", idea.hint);
    } else {
      form.set("text", idea.text);
    }
    const { signal } = this.session;
    try {
      const c = this.api("brief", form);
      const brief = await call(c.path, c.body, BriefResponse, c.opts);
      if (signal.aborted) return;
      this.mark("brief ready");
      if (brief.status === "unsuitable") {
        this.toast(S.toast.unsuitable);
        this.sendHome(S.toast.unsuitable);
        return;
      }
      if (brief.status === "nokey") {
        this.sendHome(S.composer.noKey);
        window.dispatchEvent(new Event("rm:need-key"));
        return;
      }
      if (brief.status === "unheard") {
        this.sendHome(S.composer.empty);
        return;
      }
      this.patch({ remaining: brief.remainingStories });
      await loadStageFont(brief.language, brief.title);
      if (signal.aborted) return;
      this.flow("BRIEF_OK", { brief: { title: brief.title, brief: brief.brief, sample: brief.sample }, language: brief.language, totalChapters: brief.chapters });
      if (setup.length !== "short" && brief.chapters === 1) this.toast(S.toast.sampleShort);
      this.showTitle(this.state.projectName ?? brief.title, brief.brief, brief.language);
      for (const p of this.state.coop?.players ?? []) void loadStageFont(p.lang, brief.title);
      // Co-op: the first chapter is told in the first turn's language.
      const coop = this.state.coop;
      await this.runSpine(brief.storyId, coop ? coop.players[turnOf(0, brief.chapters)].lang : brief.language, signal);
    } catch (e) {
      this.fail(e);
    }
  }

  /** The drill stays on its own page: the stage is its third card. */
  async submitRules(extraction: Extraction, setup: Setup) {
    if (this.state.phase !== "home") this.reset();
    const chosen = { aspect: setup.aspect, projectName: cleanName(setup.name) || null };
    if (!this.flow("SEND_RULES", { origin: "live", mode: "drill", source: extraction, error: false, choiceOrder: this.shuffled(), launch: null, ...chosen })) return;
    this.lastTry = () => void this.submitRules(extraction, setup);
    void this.player.unlock();
    this.home = "/drill";
    this.openEmptyStage();
    const { signal } = this.session;
    try {
      await this.runSpine(
        extraction.id,
        null,
        signal,
        extraction.rules.map((r) => r.id),
      );
    } catch (e) {
      this.fail(e);
    }
  }

  private openEmptyStage() {
    this.startedAt = performance.now();
    this.soundLogged = false;
    this.timeline = { ...this.prelude(), ...this.look() };
    this.player.startSilent();
  }

  private prelude(): Timeline {
    return {
      scene: PRELUDE_SCENE,
      lines: [],
      durationMs: Infinity,
      lang: "en",
      font: "sans-serif",
      arrivals: {},
      captions: false,
      reduced: false,
      prelude: { titleAt: 0, briefAt: 0 },
    };
  }

  private showTitle(title: string, brief: string, lang: Lang) {
    const t = this.player.now();
    clearLayoutCache();
    this.timeline = {
      ...this.timeline,
      lang,
      font: stageFont(lang),
      reduced: this.reduced,
      prelude: { title, titleAt: t, brief, briefAt: t + (this.reduced ? 0 : 900) },
    };
  }

  private async runSpine(storyId: string, language: Lang | null, signal: AbortSignal, ruleIds?: string[]) {
    const c = this.api("spine", { storyId, language, ruleIds, ...(ruleIds ? { aspect: this.state.aspect } : {}) });
    const { story } = await call(c.path, c.body, SpineResponse, c.opts);
    if (signal.aborted) return;
    const problems = checkStoryRefs(story);
    if (problems.length) {
      console.warn("[rangmanch] spine has broken references:", problems.join("; "));
      throw new ApiError("bad-response", "spine");
    }
    this.mark("spine ready");
    await loadStageFont(story.language, story.title + story.brief);
    if (signal.aborted) return;
    const heroes = story.entities.filter((m) => m.hero);
    const order = [...new Set([...heroes, ...story.entities.filter((m) => !m.hero)].map((m) => m.assetId))];
    this.flow("SPINE_OK", {
      story,
      mode: story.mode,
      language: story.language,
      brief: this.state.brief ?? { title: story.title, brief: story.brief, sample: Boolean(this.state.source?.sample) && this.state.sampleServer },
      assetOrder: order,
      assetStatus: Object.fromEntries(order.map((id) => [id, "queued"])),
      slots: { ...IDLE_SLOTS, "scene-1": "drawing" },
    });
    if (story.mode === "drill") this.leadJob = this.loadIntros(story, signal);
    const xs = heroes.length === 1 ? [180] : heroes.length === 2 ? [114, 250] : [80, 180, 286];
    if (!this.timeline.prelude?.title) this.showTitle(this.state.projectName ?? story.title, story.brief, story.language);
    this.timeline = {
      ...this.timeline,
      scene: {
        ...PRELUDE_SCENE,
        place: heroes.map((h, i) => ({
          ref: h.id,
          x: xs[i],
          y: 520,
          scale: 0.8,
          flip: i > 0 && i === heroes.length - 1,
          z: i,
          rot: 0,
          emotion: "happy",
          enter: "none",
          travel: 0,
        })),
      },
    };

    const requestedAt = performance.now();
    // The curtain waits for the first drawing of each hero only. The blind test
    // and any repair carry on behind it; a late repair shows in later scenes.
    const heroJobs = heroes.map(
      (h) => new Promise<void>((drawn) => void this.fetchAsset(h.assetId, story, true, signal, drawn).finally(drawn)),
    );
    const props = order.filter((id) => !heroes.some((h) => h.assetId === id));
    // Two at a time keeps the queue honest: queued means nobody asked yet.
    const lane = async (ids: string[]) => {
      for (const id of ids) await this.fetchAsset(id, story, false, signal);
    };
    void lane(props.filter((_, i) => i % 2 === 0)).catch(() => undefined);
    void lane(props.filter((_, i) => i % 2 === 1)).catch(() => undefined);

    const first = this.loadSlot("scene-1", {}, signal);
    void first
      .then(async () => {
        for (const slot of ["scene-2", "scene-3", "question"] as const) await this.loadSlot(slot, {}, signal);
      })
      .catch((e) => {
        // Scene 1 reports its own failure below. Later scenes stop the story here.
        if (!signal.aborted && this.state.slots["scene-1"] !== "drawing") this.fail(e);
      });
    await first;
    const heroesIn = Promise.all(heroJobs);
    const opening = this.state.scenes[this.state.slotScene["scene-1"] ?? ""];
    await Promise.all([
      Promise.race([heroesIn, delay(Math.max(0, HERO_DEADLINE - (performance.now() - requestedAt)), signal)]),
      // A short wait for the opening backdrop. A late one joins at the next scene.
      within(this.paintingFor(opening), PAINT_WAIT, undefined),
      // Intros never hold the curtain for long: a late one joins a later scene.
      within(this.leadJob ?? Promise.resolve(), 3_500, undefined),
    ]);
    if (signal.aborted) return;
    // Let the last hero finish drawing itself before the curtain.
    const lastArrival = Math.max(0, ...Object.values(this.timeline.arrivals).filter((v) => v > 0));
    // The voice starts while the last strokes are still going on.
    const left = lastArrival ? lastArrival + SKETCH_MS * 0.35 - this.player.now() : 0;
    if (left > 0 && !this.reduced) await delay(left, signal);
    this.mark("curtain");
    this.lastTry = null;
    // The story is playing, so the box no longer needs to hold the words.
    this.patch({ draft: null });
    this.flow("PLAY", { curtain: this.state.curtain + 1 });
    this.enter("scene-1");
  }

  /* ---------- drawings ---------- */

  private setAsset(id: string, status: AssetStatus) {
    this.patch({ assetStatus: { ...this.state.assetStatus, [id]: status }, assetTick: this.state.assetTick + 1 });
  }

  private async requestAsset(id: string, story: Story, repair: boolean): Promise<PreparedAsset | null> {
    const c = this.api("asset", { storyId: story.id, assetId: id, repair });
    const { asset } = await call(c.path, c.body, AssetResponse, c.opts);
    if (asset.id !== id || checkAssetRefs(asset).length) return null;
    const prepared = prepareAsset(asset);
    return isDrawable(prepared) ? prepared : null;
  }

  private async fetchAsset(id: string, story: Story, hero: boolean, signal: AbortSignal, onDrawn?: () => void) {
    this.setAsset(id, "drawing");
    let prepared: PreparedAsset | null = null;
    let repaired = false;
    for (let attempt = 0; attempt < 2 && !prepared; attempt++) {
      repaired = attempt > 0;
      if (attempt) this.setAsset(id, "repairing");
      try {
        prepared = await this.requestAsset(id, story, attempt > 0);
      } catch (e) {
        if (signal.aborted || (e instanceof ApiError && e.kind === "aborted")) return;
      }
      if (signal.aborted) return;
    }
    if (!prepared) {
      this.setAsset(id, "simple");
      return;
    }
    this.arrive(id, prepared);
    onDrawn?.();
    if (!hero || prepared.asset.reviewed) {
      this.setAsset(id, "ready");
      return;
    }
    this.setAsset(id, "checking");
    if (await this.heroCheck(prepared, story, signal)) {
      if (!signal.aborted) this.setAsset(id, "ready");
      return;
    }
    if (signal.aborted) return;
    // One repair per drawing. If it has been used, the drawing stays as it is.
    if (repaired) {
      this.setAsset(id, "ready");
      return;
    }
    this.setAsset(id, "repairing");
    try {
      const fixed = await this.requestAsset(id, story, true);
      if (signal.aborted) return;
      if (fixed) {
        // A late repair never changes the scene that is already playing.
        if (this.state.phase === "drawing") this.arrive(id, fixed);
        else this.lateRepairs.set(id, fixed);
      }
      this.setAsset(id, "ready");
    } catch {
      if (!signal.aborted) this.setAsset(id, "ready");
    }
  }

  /** Puts a drawing on stage now, or in the next silence if someone is talking. */
  private arrive(id: string, prepared: PreparedAsset) {
    this.assets = { ...this.assets, [id]: prepared };
    const t = this.player.now();
    this.timeline = {
      ...this.timeline,
      arrivals: { ...this.timeline.arrivals, [id]: nextGap(this.timeline, t) },
      standIns: { ...this.timeline.standIns, [id]: true },
    };
    // Whoever is drawn on the empty stage should not be sketched twice.
    const onStage = this.timeline.scene.place.some((q) => this.story.entities.find((m) => m.id === q.ref)?.assetId === id);
    if (onStage) this.seen.add(id);
    this.mark(`drawing: ${id}`);
  }

  /** The blind test: can a stranger tell what this is? One repair if not, and no score on screen. */
  private async heroCheck(prepared: PreparedAsset, story: Story, signal: AbortSignal): Promise<boolean> {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 256;
      const ctx = canvas.getContext("2d", LASTING);
      if (!ctx) return true;
      drawAssetSquare(ctx, prepared, story.palette, { background: "#ffffff" });
      const png = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
      if (!png || signal.aborted) return true;
      const form = new FormData();
      form.set("image", png, "hero.png");
      form.set("storyId", story.id);
      form.set("assetId", prepared.asset.id);
      const c = this.api("clef-check", form);
      return (await call(c.path, c.body, ClefResponse, c.opts)).ok;
    } catch {
      return true; // The check is a bonus. Never hold up a story for it.
    }
  }

  /* ---------- scenes and voices ---------- */

  private setSlot(slot: Slot, status: SlotStatus) {
    this.patch({ slots: { ...this.state.slots, [slot]: status } });
  }

  private async fetchScene(slot: Slot, verdict: Verdict | undefined, signal: AbortSignal, quiet = false): Promise<Scene> {
    const body = { storyId: this.story.id, language: this.state.language, part: slot, ...(verdict ? { verdict } : {}) };
    const c = this.api("scenes", body);
    const { scenes } = await call(c.path, c.body, ScenesResponse, quiet ? { signal } : c.opts);
    const scene = scenes.find((s) => s.slot === slot);
    if (!scene) throw new ApiError("bad-response", "scenes", slot);
    return scene;
  }

  private async loadSlot(slot: Slot, options: { verdict?: Verdict }, signal: AbortSignal): Promise<string | null> {
    this.pendingScenes++;
    try {
      return await this.fetchSlot(slot, options, signal);
    } finally {
      this.pendingScenes--;
    }
  }

  private async fetchSlot(slot: Slot, { verdict }: { verdict?: Verdict }, signal: AbortSignal): Promise<string | null> {
    this.setSlot(slot, "drawing");
    const scene = await this.fetchScene(slot, verdict, signal);
    if (signal.aborted) return null;
    this.learnScenes([scene]);
    this.patch({ slotScene: { ...this.state.slotScene, [slot]: scene.id } });
    await this.voice(this.linesOf(scene), signal);
    if (signal.aborted) return null;
    if (this.state.slots[slot] === "drawing") this.setSlot(slot, "ready");
    this.mark(`${slot} ready`);
    if (this.waitingFor === slot) this.enter(slot);
    this.weaveNext();
    return scene.id;
  }

  /** Adds scenes after checking their references. They stay off the timeline until a slot points at them. */
  private learnScenes(scenes: Scene[], story = this.story) {
    const byId = { ...this.state.scenes };
    for (const scene of scenes) {
      const bad = checkSceneRefs(story, scene);
      if (bad.length) {
        console.warn("[rangmanch] scene has broken references:", bad.join("; "));
        throw new ApiError("bad-response", "scenes", bad[0]);
      }
      byId[scene.id] = scene;
    }
    this.patch({ scenes: byId });
    for (const scene of scenes) this.wantPainting(scene, story.id);
  }

  /* ---------- painted backdrops ---------- */

  private placeOf(scene: Scene | undefined) {
    const setting = scene?.setting;
    return setting && this.places.find((p) => p.keys.has(setting.key));
  }

  private paintingFor(scene: Scene | undefined): Promise<void> {
    return this.placeOf(scene)?.job ?? Promise.resolve();
  }

  /** Attaches known paintings to scenes, and learns those that saved stories bring with them. */
  private painted(scenes: Record<string, Scene>): Record<string, Scene> {
    let out = scenes;
    for (const [id, scene] of Object.entries(scenes)) {
      if (!scene.setting) continue;
      const place = this.placeOf(scene);
      if (scene.painting) {
        if (!place) this.places.push({ text: scene.setting.text, keys: new Set([scene.setting.key]), job: Promise.resolve(), painting: scene.painting });
      } else if (place?.painting) {
        if (out === scenes) out = { ...scenes };
        out[id] = { ...scene, painting: place.painting };
      }
    }
    return out;
  }

  /** Asks for a location's painting once. Never holds anything up, and failure just keeps the preset. */
  private wantPainting(scene: Scene, storyId: string) {
    const { setting } = scene;
    if (!setting || scene.painting || this.state.mode !== "open" || this.placeOf(scene)) return;
    // A story saved without paintings keeps the art it was made with, even when it grows.
    if (this.still && !this.places.length) return;
    const near = this.places.find((p) => samePlace(p.text, setting.text));
    if (near) {
      near.keys.add(setting.key);
      if (near.painting) this.patch({ scenes: { ...this.state.scenes } });
      return;
    }
    if (this.places.length >= MAX_PAINTINGS) return;
    const { signal } = this.session;
    const place: (typeof this.places)[number] = { text: setting.text, keys: new Set([setting.key]), job: Promise.resolve() };
    this.places.push(place);
    const c = this.api("backdrop", { storyId, setting: setting.key });
    place.job = call(c.path, c.body, BackdropResponse, { signal, timeoutMs: c.opts.timeoutMs })
      .then(({ painting }) => {
        if (signal.aborted) return;
        place.painting = painting;
        this.patch({ scenes: { ...this.state.scenes } });
        this.mark(`backdrop: ${setting.text}`);
        // A story already kept on this device gets the painting too.
        if (this.savedId && !this.still) void this.writeRecord(this.savedId);
      })
      .catch(() => undefined);
  }

  private linesOf(scene: Scene): SpokenLine[] {
    const q = this.story.question;
    return scene.slot === "question" ? [...scene.lines, { id: q.reaskId, text: q.reask, who: q.asker }] : scene.lines;
  }

  private clipKey(lineId: string, lang = this.state.language) {
    const own = myVoices.voiceFor(this.speakers.get(lineId) ?? "");
    return own ? `${own.id}~${lang}:${lineId}` : `${lang}:${lineId}`;
  }

  /** The clip to play: the chosen voice, or the standard one if that is not there. */
  private clipFor(lineId: string, lang = this.state.language): Clip | undefined {
    return this.clips.get(this.clipKey(lineId, lang)) ?? this.clips.get(`${lang}:${lineId}`) ?? undefined;
  }

  /** True once the line is spoken in the visitor's cloned voice. */
  private async cloneLine(line: SpokenLine, lang: Lang, signal: AbortSignal): Promise<boolean> {
    const voice = myVoices.voiceFor(line.who);
    if (!voice) return false;
    const key = `${voice.id}~${lang}:${line.id}`;
    if (this.clips.get(key)) return true;
    if ((this.cloneFails.get(voice.id) ?? 0) < 2) {
      try {
        const data = await speakCloned(voice, line.text, lang, signal);
        const clip = await within(this.player.decode(data), 4000, null);
        if (clip) {
          clip.data = data;
          if (!signal.aborted) this.clips.set(key, clip);
          this.cloneFails.delete(voice.id);
          return true;
        }
      } catch (e) {
        if (signal.aborted) return false;
        this.cloneFails.set(voice.id, (this.cloneFails.get(voice.id) ?? 0) + 1);
        if (!this.toldFallback) {
          this.toldFallback = true;
          this.toast(`${voice.name}'s voice could not be used just now, so the storyteller is filling in. ${voiceProblem(e)}`, "error");
        }
      }
    }
    return false;
  }

  private choiceOfVoices() {
    const { narrator, cast } = myVoices.get();
    return JSON.stringify([narrator, cast]);
  }

  private voicesChanged() {
    // A deleted voice takes its audio with it.
    const kept = new Set(myVoices.get().voices.map((v) => v.id));
    for (const key of [...this.clips.keys()]) if (key.includes("~") && !kept.has(key.split("~")[0])) this.clips.delete(key);
    const choice = this.choiceOfVoices();
    if (choice === this.voiceChoice) return;
    this.voiceChoice = choice;
    this.cloneFails.clear();
    this.toldFallback = false;
    void this.revoice();
  }

  /** Readies the lines already on stage in the newly chosen voice, then restarts the scene. */
  private async revoice() {
    const { phase, story, slotScene, scenes, language } = this.state;
    if (!story || !language || phase === "home" || isLoading(phase)) return;
    const run = ++this.revoiceRun;
    const { signal } = this.session;
    const lines = Object.values(slotScene).flatMap((id) => (id && scenes[id] ? this.linesOf(scenes[id]) : []));
    const narrator = myVoices.voiceFor("narrator");
    if (narrator) this.toast(`Warming up ${narrator.name}'s voice…`);
    await this.voice(lines, signal);
    if (signal.aborted || run !== this.revoiceRun) return;
    if (this.state.phase !== "playing" || this.state.holding) return;
    if (this.state.paused) this.restartOnResume = true;
    else this.jump(this.state.slot);
  }

  /* ---------- the story reel ---------- */

  /** Why a reel cannot be made yet. Showcases and saved stories need not be watched to the end. */
  reelBlock(state: AppState = this.state): string | null {
    const block = exportBlock(state);
    if (!block) return null;
    const { story, language, phase, translating, error, totalChapters, book } = state;
    if (!this.still || !story || !language || phase === "home" || isLoading(phase) || translating || error) return block;
    if (totalChapters > 1 && !(book.length === totalChapters && book.slice(0, -1).every((c) => c.verdict))) return block;
    return null;
  }

  /** Like the export snapshot, with every line voiced. For a finished-story source, `verdict` picks the ending. */
  async reelSnapshot(verdict: Verdict): Promise<ExportSnapshot | null> {
    const { signal } = this.session;
    if (this.reelBlock()) return null;
    if (!exportBlock(this.state)) {
      const snap = this.exportSnapshot();
      if (!snap) return null;
      for (const part of snap.parts) await this.voice(this.linesOf(part.scene), signal, snap.language, snap.story, true);
      return signal.aborted ? null : this.exportSnapshot();
    }
    const still = this.still;
    const { story, language, mode, scenes, slotScene, brief, book, totalChapters, aspect } = this.state;
    if (!still || !story || !language) return null;
    const final = totalChapters > 1 ? book[totalChapters - 1] : undefined;
    let chosen = verdict;
    let ends = still.endings(chosen, language).filter(Boolean);
    if (ends.length < 2) {
      chosen = verdict === "safe" ? "unsafe" : "safe";
      ends = still.endings(chosen, language).filter(Boolean);
    }
    const held = final ? [scenes[final.slotScene["ending-1"] ?? ""], scenes[final.slotScene["ending-2"] ?? ""]] : [];
    if (final?.verdict === chosen && held.every(Boolean)) ends = held;
    if (ends.length < 2) return null;
    const chapters = final ? book.slice(0, totalChapters) : [{ story, slotScene, verdict: chosen }];
    const parts: ExportSnapshot["parts"] = [];
    const clips: Record<string, Clip> = {};
    for (const [i, c] of chapters.entries()) {
      const last = i === chapters.length - 1;
      const list = [...MAIN_SLOTS.map((slot) => ({ slot: slot as Slot, scene: scenes[c.slotScene[slot] ?? ""] })), ...(last ? [{ slot: "ending-1" as Slot, scene: ends[0] }, { slot: "ending-2" as Slot, scene: ends[1] }] : [])];
      if (list.some((p) => !p.scene)) return null;
      const answered = last ? chosen : (c.verdict as Verdict);
      parts.push(...list.map((p) => ({ ...p, question: c.story.question, verdict: answered, ...(final ? { chapter: i } : {}) })));
      const lines = list.flatMap((p) => (p.slot === "question" ? [...p.scene.lines, { id: c.story.question.reaskId, text: c.story.question.reask, who: c.story.question.asker }] : p.scene.lines));
      await this.voice(lines, signal, language, c.story, true);
      if (signal.aborted) return null;
      for (const line of lines) {
        const clip = this.clipFor(line.id, language);
        if (clip) clips[line.id] = clip;
      }
    }
    const shown = chapters[chapters.length - 1].story;
    return { story: shown, language, mode, aspect, verdict: chosen, title: titleOf(this.state) ?? story.title, brief: brief?.brief ?? story.brief, parts, clips, assets: { ...this.assets, ...Object.fromEntries(this.lateRepairs) } };
  }

  private async voice(lines: SpokenLine[], signal: AbortSignal, lang = this.state.language, story = this.story, quiet = false) {
    const { still } = this;
    await Promise.all(
      lines.map(async (line) => {
        this.speakers.set(line.id, line.who);
        // A chosen "Apni Awaaz" voice speaks first; anything wrong there falls through to the standard cast.
        if (await this.cloneLine(line, lang as Lang, signal)) return;
        const key = `${lang}:${line.id}`;
        if (this.clips.get(key)) return;
        let clip: Clip | null = null;
        try {
          const job = () => (still ? (isWoven(line.id) ? this.sayLine(line, story, lang as Lang) : still.audio(line.id, lang as Lang)) : this.requestVoice(line, story, lang as Lang, quiet));
          // A finished story only plays a recording: six seconds is plenty. With no key
          // a showcase must stay silent and free, so it gets no live voice either.
          const budget = !still || getApiKey() ? 25_000 : 6_000;
          let data = await within(job(), budget, null);
          // One dropped voice line must not leave a whole scene silent, so it is asked for once more.
          if (!data && budget > 6_000 && !signal.aborted) {
            await delay(900, signal).catch(() => undefined);
            if (!signal.aborted) data = await within(job(), budget, null);
          }
          clip = data ? await within(this.player.decode(data), 4000, null) : null;
          // The encoded voice is kept for "Recent" and for exports. The mic recording never is.
          if (clip && data) clip.data = data;
        } catch (e) {
          if (e instanceof ApiError && e.kind === "aborted") return;
        }
        if (!signal.aborted) this.clips.set(key, clip);
      }),
    );
  }

  private async requestVoice(line: SpokenLine, story: Story, language: Lang, quiet: boolean): Promise<ArrayBuffer | null> {
    const c = this.api("tts", { storyId: story.id, language, lineId: line.id, text: line.text, speaker: line.who });
    const res = await call(c.path, c.body, TtsResponse, quiet ? { signal: c.opts.signal } : c.opts);
    if (res.audioBase64) {
      const bin = atob(res.audioBase64);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out.buffer;
    }
    if (!res.url) return null;
    const file = await fetch(res.url, { signal: this.session.signal });
    return file.ok ? file.arrayBuffer() : null;
  }

  private timelineFor(scene: Scene): Timeline {
    const story = this.story;
    const lang = this.state.language ?? story.language;
    const clips = Object.fromEntries(scene.lines.map((l) => [l.id, this.clipFor(l.id)]));
    const arrivals: Record<string, number> = {};
    let fresh = 0;
    for (const place of [...scene.place].sort((a, b) => a.z - b.z)) {
      const id = story.entities.find((m) => m.id === place.ref)?.assetId;
      if (!id || !this.assets[id] || id in arrivals) continue;
      // Anything the audience has not seen yet sketches itself in.
      arrivals[id] = this.seen.has(id) ? PRESENT : 60 + fresh++ * 220;
      this.seen.add(id);
    }
    for (const id of Object.keys(this.assets)) if (!(id in arrivals)) arrivals[id] = PRESENT;
    const { captionSize, reduced, frame } = this.look();
    const built = buildTimeline(scene, story, clips, { font: stageFont(lang), arrivals, reduced, captions: this.state.captions });
    const rules = this.state.mode === "drill" && this.state.origin === "live" ? (this.state.source?.rules ?? []) : [];
    const lines = built.lines.map((l) => {
      if (!rules.length) return l;
      if (isLead(l.id)) return { ...l, kind: "lead" as const };
      const rule = scene.lines.find((x) => x.id === l.id)?.sourcePath;
      const n = rules.findIndex((r) => r.id === rule);
      return n >= 0 && scene.slot.startsWith("scene-") ? { ...l, kind: "rule" as const, tag: `Rule ${n + 1} of ${rules.length} · exact words` } : l;
    });
    return { ...built, lines, lang, captionSize, frame };
  }

  private enter(slot: Slot) {
    const id = this.state.slotScene[slot];
    const status = this.state.slots[slot];
    if (!id || status === "waiting" || status === "drawing" || this.weaving?.slot === slot) {
      // Hold the last frame. The clock keeps running, so everyone keeps breathing.
      this.waitingFor = slot;
      this.patch({ holding: true });
      return;
    }
    this.waitingFor = null;
    if (this.lateRepairs.size) {
      this.lateRepairs.forEach((asset, key) => (this.assets = { ...this.assets, [key]: asset }));
      this.lateRepairs.clear();
      this.patch({ assetTick: this.state.assetTick + 1 });
    }
    let scene = this.state.scenes[id];
    // It missed this place's first showing: bring it in gently now.
    const fadeBackdrop = Boolean(scene.painting && scene.setting && this.shownBare.delete(scene.setting.key));
    if (!scene.painting && scene.setting) this.shownBare.add(scene.setting.key);
    const before = this.timeline.prelude ? undefined : this.timeline.mood;
    const slots = { ...this.state.slots };
    for (const s of SLOTS) if (slots[s] === "playing") slots[s] = "played";
    slots[slot] = "playing";
    const patch: Partial<AppState> = { slot, slots, holding: false, paused: false, needsTap: false, speaking: null, said: null, activeLine: null };
    // Whatever lies before this point is past, even if it was skipped over.
    this.hearSlots(SLOTS.indexOf(slot));

    if (slot === "question") {
      const again = this.state.ask > 0;
      const q = this.story.question;
      if (again) scene = { ...scene, lines: [{ id: q.reaskId, who: q.asker, text: q.reask, emotion: "worried" }] };
      if (this.state.phase === "playing") this.flow("ASK", patch);
      else this.patch(patch);
      // The bubble shows the question at once, so the transcript does too.
      const asked = this.state.scenes[id].lines[0];
      if (asked) this.hear([heardKey(id, asked.id), ...(again ? [heardKey(id, q.reaskId)] : [])]);
      // The question has its own bubble, so it is not captioned twice.
      this.timeline = { ...this.timelineFor(scene), fadeBackdrop, captions: false, question: { asker: q.asker, tiltFrom: again ? 0 : undefined } };
      this.rememberFork();
    } else {
      this.patch(patch);
      const tone = slot.startsWith("ending") ? this.state.outcome?.verdict : undefined;
      this.timeline = { ...this.timelineFor(scene), fadeBackdrop, tone };
    }
    this.patch({ soundMissing: this.player.deaf || this.timeline.lines.some((l) => !l.voiced) });
    this.lastLine = null;
    this.advanced = false;
    this.player.play(this.timeline, Object.fromEntries(this.timeline.lines.map((l) => [l.id, this.clipFor(l.id)])));
    if (!this.soundLogged) {
      this.soundLogged = true;
      this.mark("first sound");
    }
    if (this.player.waiting) {
      // Opened from a link: show the finished scene behind "Tap to play", not an empty one.
      this.timeline = { ...this.timeline, arrivals: Object.fromEntries(Object.keys(this.timeline.arrivals).map((id) => [id, PRESENT])) };
      this.patch({ needsTap: true });
      return;
    }
    setTimeout(() => {
      if (this.player.blocked && !this.state.paused) this.patch({ needsTap: true });
    }, 450);
    const mood = moodOf(scene, this.state.mode, slot, this.state.outcome?.verdict);
    this.timeline = { ...this.timeline, mood, moodFrom: before ?? mood, camera: cameraFor(scene, this.state.mode, slot, mood) };
    const made = this.woven.get(scene.id);
    if (made && made.sig !== "played") {
      made.sig = "played";
      whispers.played(made.acted);
    }
    queueMicrotask(() => this.weaveNext());
  }

  /* ---------- stage whisper ---------- */

  /** The first beat still ahead of the audience. The question itself is never rewritten. */
  private nextBeat(): Slot | null {
    const { phase, slot, slots, slotScene, mode } = this.state;
    if (mode !== "open" || phase === "home" || phase === "done" || isLoading(phase)) return null;
    const ahead = SLOTS.slice(SLOTS.indexOf(slot) + 1).filter((s) => s !== "question");
    return ahead.find((s) => slotScene[s] && slots[s] === "ready") ?? null;
  }

  /** Rewrites the next beat for the armed whispers, or puts it back when they are withdrawn. */
  weaveNext() {
    if (this.weaving || this.state.translating) return;
    const slot = this.nextBeat();
    const { story, scenes, slotScene, language, brief } = this.state;
    if (!slot || !story || !language) return;
    const id = slotScene[slot]!;
    const made = this.woven.get(id);
    const original = scenes[made?.from ?? id];
    if (!original) return;
    const armed = whispers.armed().filter((w) => story.entities.some((e) => e.id === w.who));
    const sig = armed.length ? `${original.id}|${JSON.stringify(armed)}` : "";
    if ((made?.sig ?? "") === sig) return;
    // A beat that has already been performed stays as it was performed.
    if (!sig && made?.sig === "played") return;
    if (sig && sig === this.weaveFailed) return;
    if (!sig) {
      this.patch({ slotScene: { ...slotScene, [slot]: original.id } });
      return;
    }
    const job = { slot, sig };
    this.weaving = job;
    whispers.setWeaving(true);
    const { signal } = this.session;
    const nameOf = (who: string) => story.entities.find((e) => e.id === who)?.nameLocal ?? "Narrator";
    const soFar = SLOTS.slice(0, SLOTS.indexOf(slot)).flatMap((s) => scenes[slotScene[s] ?? ""]?.lines.map((l) => `${nameOf(l.who)}: ${l.text}`) ?? []);
    const Out = z.object({ changes: z.array(z.object({ who: z.string(), text: z.string(), emotion: z.enum(["neutral", "happy", "worried", "surprised"]), nod: z.string() })) });
    void (async () => {
      let done = false;
      try {
        const res = await call(
          "whisper",
          { language, title: story.title, brief: brief?.brief ?? story.brief, soFar: soFar.slice(-30), next: original.lines.map((l) => ({ who: l.who, name: nameOf(l.who), text: l.text })), whispers: armed },
          Out,
          { signal, timeoutMs: 20_000 },
        );
        const changes: Change[] = res.changes;
        if (signal.aborted || this.weaving !== job) return;
        if (!changes.length) throw new Error("no change");
        const scene = weave(original, changes, ++this.weaveSeq);
        await this.voice(scene.lines, signal);
        if (signal.aborted || this.weaving !== job || this.state.language !== language) return;
        this.woven.set(scene.id, { from: original.id, sig, acted: changes.map((c) => ({ who: c.who, cue: armed.find((a) => a.who === c.who)?.cue ?? "", nod: c.nod })) });
        this.patch({ scenes: { ...this.state.scenes, [scene.id]: scene } });
        this.patch({ slotScene: { ...this.state.slotScene, [slot]: scene.id } });
        done = true;
      } catch (e) {
        if (!signal.aborted) this.toast(e instanceof ApiError && e.kind === "need-key" ? "Add your Sarvam key so whispers can change the story." : "Your whisper didn't reach them this time. The story carries on.", "info");
      } finally {
        if (this.weaving === job) {
          this.weaving = null;
          if (!done) this.weaveFailed = sig;
          whispers.setWeaving(false);
          if (!signal.aborted) {
            if (this.waitingFor === slot) this.enter(slot);
            // A cue edited while this one was being woven is picked up now.
            else if (done) this.weaveNext();
          }
        }
      }
    })();
  }

  private unweave() {
    this.weaving = null;
    this.weaveFailed = "";
    whispers.setWeaving(false);
    if (!this.woven.size) return;
    const back = (slots: Partial<Record<Slot, string>>) => Object.fromEntries(Object.entries(slots).map(([s, id]) => [s, this.woven.get(id as string)?.from ?? id]));
    for (const [code, c] of this.shelf) this.shelf.set(code, { ...c, slotScene: back(c.slotScene) });
    this.patch({
      slotScene: back(this.state.slotScene),
      book: this.state.book.map((c) => ({ ...c, slotScene: back(c.slotScene) })),
      scenes: Object.fromEntries(Object.entries(this.state.scenes).filter(([id]) => !this.woven.has(id))),
    });
    this.woven.clear();
  }

  private async sayLine(line: SpokenLine, story: Story, lang: Lang): Promise<ArrayBuffer | null> {
    const showcase = isFixtureId(story.id);
    return sayBytes({ language: lang, text: line.text, who: line.who, ...(showcase ? { showcase: story.id } : { storyId: story.id }), cast: story.entities.map((e) => e.id) }, this.session.signal).catch(() => null);
  }

  /* ---------- safety drill intros ---------- */

  setIntros(on: boolean) {
    this.intros = on;
    saveIntros(on);
    this.patch({ scenes: { ...this.state.scenes } });
    const { story, mode, origin } = this.state;
    if (on && story && mode === "drill" && origin === "live" && !this.leads.size) this.leadJob = this.loadIntros(story, this.session.signal);
  }

  private withIntros(scenes: Record<string, Scene>, next: AppState): Record<string, Scene> {
    if (next.mode !== "drill") return scenes;
    return decorate(scenes, next.language, this.leads, this.intros, (id) => Boolean(this.clips.get(`${next.language}:${id}`)));
  }

  /**
   * Asks for one lead-in per rule and voices it before it is shown. Anything that
   * fails or is slow is simply left out: the exact rule then plays on its own.
   */
  private async loadIntros(story: Story, signal: AbortSignal) {
    const { source, language } = this.state;
    const lang = language ?? story.language;
    const rules = source?.rules ?? [];
    if (!this.intros || !rules.length) return;
    const Out = z.object({ items: z.array(z.object({ ruleId: z.string(), who: z.string(), lead: z.string() })) });
    try {
      const res = await call(
        "drill-wrap",
        { language: lang, title: story.title, rules: rules.map((r) => ({ id: r.id, text: r.text.slice(0, 600) })), cast: story.entities.map((e) => ({ id: e.id, name: e.nameLocal })) },
        Out,
        { signal, timeoutMs: 15_000 },
      );
      await Promise.all(
        res.items.map(async (item) => {
          if (!story.entities.some((e) => e.id === item.who)) return;
          const id = leadId(lang, item.ruleId);
          await this.voice([{ id, text: item.lead, who: item.who }], signal, lang, story, true);
          if (signal.aborted || !this.clips.get(`${lang}:${id}`)) return;
          this.leads.set(item.ruleId, item);
          this.patch({ scenes: { ...this.state.scenes } });
        }),
      );
    } catch {
      // Rules only.
    }
  }

  /** Called once per frame by the canvas. Returns scene time. */
  frame(): number {
    const t = this.player.now();
    const tl = this.timeline;
    this.syncAmbience(Boolean(lineAt(tl, t)));
    if (tl.prelude) return t;
    if (this.player.deaf && !this.state.soundMissing) this.patch({ soundMissing: true });
    const line = lineAt(tl, t);
    const key = line?.id ?? null;
    if (key !== this.lastLine) {
      this.lastLine = key;
      const name = line && line.who !== "narrator" ? (this.story.entities.find((m) => m.id === line.who)?.nameLocal ?? null) : null;
      this.patch({
        speaking: line && line.who !== "narrator" ? line.who : null,
        said: line ? { who: name, text: line.text } : this.state.said,
      });
      if (line) {
        this.patch({ activeLine: line.id });
        this.hear([heardKey(tl.scene.id, line.id)]);
      }
    }
    if (!this.advanced) {
      const last = tl.lines[tl.lines.length - 1];
      const over = tl.question ? t >= (last?.endMs ?? 0) + 150 : t >= tl.durationMs;
      if (over) {
        this.advanced = true;
        this.advance();
      }
    }
    return t;
  }

  private advance() {
    const { phase, slot } = this.state;
    if (phase === "question") this.flow("LISTEN");
    else if (phase === "playing") this.enter(SLOTS[Math.min(3, SLOTS.indexOf(slot) + 1)]);
    else if (phase === "ending" && slot === "ending-1") this.enter("ending-2");
    else if (phase === "ending") {
      if (this.state.outcome?.verdict === "safe") this.timeline = { ...this.timeline, confettiFrom: this.player.now() };
      this.setSlot("ending-2", "played");
      this.hearSlots(SLOTS.length);
      this.rememberEnding();
      this.flow("FINISH", { speaking: null });
      void this.keepStory();
    }
  }

  /* ---------- question ---------- */

  private shuffled(): [Verdict, Verdict] {
    return Math.random() < 0.5 ? ["safe", "unsafe"] : ["unsafe", "safe"];
  }

  /** The server decides. A finished story already knows where each button leads. */
  async answer(reply: { choice: Verdict } | { audio: Blob }) {
    // A language switch in flight would leave the ending in the old language.
    if (this.state.translating) return;
    if (!this.flow("JUDGE", { answer: null, judgeError: false })) return;
    const { signal } = this.session;
    const t = this.player.now();
    if (this.timeline.question) this.timeline = { ...this.timeline, question: { ...this.timeline.question, thinkingFrom: t } };
    if ("choice" in reply) this.patch({ chosen: reply.choice });
    try {
      const pause = delay(700, signal);
      // If the request fails first, the story may be torn down while this is still pending.
      pause.catch(() => undefined);
      let result: Answer;
      if (this.still) {
        if (!("choice" in reply)) throw new ApiError("bad-request", "answer", "audio");
        result = { verdict: reply.choice, heardEnglish: null };
      } else {
        const form = new FormData();
        form.set("storyId", this.story.id);
        form.set("language", String(this.state.language));
        form.set("attempt", String(this.state.ask));
        if (this.state.totalChapters > 1) form.set("chapter", codeOf(this.state.book.slice(0, this.state.chapter)));
        if ("choice" in reply) form.set("choice", reply.choice);
        else form.set("audio", reply.audio, reply.audio.type.includes("mp4") ? "answer.m4a" : "answer.webm");
        const c = this.api("answer", form);
        result = await call(c.path, c.body, AnswerResponse, c.opts);
      }
      await pause;
      if (signal.aborted) return;
      const { verdict } = result;
      if (verdict === "unclear") {
        this.patch({ misses: [...this.state.misses, result.heardEnglish ?? ""] });
        if (this.state.ask === 0) {
          this.flow("UNCLEAR", { ask: 1, answer: result, chosen: null });
          this.enter("question");
        } else {
          this.stopThinking();
          this.flow("UNCLEAR_AGAIN", { ask: 2, answer: result, chosen: null });
        }
        return;
      }
      this.patch({ answer: result, chosen: verdict, path: verdict === this.state.path ? verdict : null });
      const q = this.story.question;
      this.decide(verdict[0], "choice", verdict === "safe" ? q.safeLabel : q.unsafeLabel, ratingOf(verdict), result.heardEnglish ?? undefined);
      if (this.state.chapter < this.state.totalChapters - 1) {
        await this.nextChapter(verdict, result, signal);
        return;
      }
      await Promise.all([this.loadEndings(verdict, signal), delay(result.heardEnglish ? 1900 : 700, signal)]);
      if (signal.aborted) return;
      this.stopThinking();
      this.keepChapter(verdict, verdict[0]);
      this.flow("RESOLVE", { path: verdict, outcome: { verdict, kind: "choice" } });
      this.weaveNext();
      this.enter("ending-1");
    } catch (e) {
      if (signal.aborted) return;
      this.stopThinking();
      this.patch({ writing: false });
      if (e instanceof ApiError && e.kind === "quota") {
        // Speech costs credits, buttons do not. Only a missing ending ends the story.
        if ("audio" in reply) {
          this.flow("JUDGE_FAILED", { chosen: null, answer: null, voiceOff: true });
          this.toast(S.composer.voiceUsedUp);
        } else this.showcaseMode();
        return;
      }
      this.flow("JUDGE_FAILED", { chosen: null, answer: null, judgeError: true });
      if (this.still) this.toast(S.toast.endingMissing);
      else this.explain(e);
    }
  }

  /* ---------- chapters ---------- */

  /** The chapter on stage, as it will be kept. The first one is made on the first choice. */
  private currentChapter(verdict: Verdict | null, step?: string): Chapter {
    const { book, chapter, slotScene } = this.state;
    const main = Object.fromEntries(MAIN_SLOTS.map((s) => [s, slotScene[s]]));
    const held = book[chapter];
    const code = held?.code ?? codeOf(book.slice(0, chapter));
    // The endings belong to the last chapter and are remembered so it can be revisited.
    const ends = slotScene["ending-1"] ? { "ending-1": slotScene["ending-1"], "ending-2": slotScene["ending-2"] } : {};
    return { code, story: this.story, slotScene: { ...main, ...ends }, verdict: verdict ?? held?.verdict ?? null, step: step ?? held?.step };
  }

  private keepChapter(verdict: Verdict, step: string) {
    const { book, chapter } = this.state;
    const done = this.currentChapter(verdict, step);
    this.patch({ book: [...book.slice(0, chapter), done, ...book.slice(chapter + 1)] });
    this.shelf.set(done.code, done);
  }

  /** A midway choice: go on to the chapter it leads to, writing it first if this is a new road. */
  private async nextChapter(verdict: Verdict, answer: Answer, signal: AbortSignal) {
    const { chapter, book, coop, totalChapters } = this.state;
    const step: string = verdict[0];
    const done = this.currentChapter(verdict, step);
    const road = `${done.code}${step}`;
    const language = coop ? coop.players[turnOf(chapter + 1, totalChapters)].lang : this.state.language;
    const seen = book[chapter]?.step === step ? book[chapter + 1] : this.shelf.get(road);
    const known = seen && (this.still || seen.story.language === language) ? seen : undefined;
    let shelf: Chapter[];
    if (known && book[chapter]?.step === step) shelf = book.map((c, i) => (i === chapter ? done : c));
    else if (known) shelf = [...book.slice(0, chapter), done, { ...known, verdict: null, step: undefined }];
    else {
      // A finished story holds only the roads that were taken.
      if (this.still && !this.still.grow) throw new ApiError("unavailable", "chapter");
      this.patch({ writing: true });
      const c = this.api("chapter", { storyId: this.story.id, language, trail: [...road] });
      const res = await call(c.path, c.body, ChapterResponse, c.opts);
      if (signal.aborted) return;
      const problems = checkStoryRefs(res.story);
      const slotScene = Object.fromEntries(res.scenes.map((s) => [s.slot, s.id]));
      if (problems.length || MAIN_SLOTS.some((s) => !slotScene[s])) throw new ApiError("bad-response", "chapter", problems[0]);
      this.learnScenes(res.scenes, res.story);
      this.grew = true;
      // Another road replaces everything that followed this choice.
      shelf = [...book.slice(0, chapter), done, { code: road, story: res.story, slotScene, verdict: null }];
    }
    this.shelf.set(done.code, done);
    const next = shelf[chapter + 1];
    this.shelf.set(next.code, next);
    await loadStageFont(next.story.language, next.story.title + next.story.question.text);
    this.joinPending(next);
    await delay(answer.heardEnglish ? 1500 : 500, signal);
    this.stopThinking();
    this.hearSlots(MAIN_SLOTS.length);
    this.patch({ writing: false });
    this.stageChapter(shelf, chapter + 1, "NEXT_ACT");
  }

  /** Puts a chapter on the stage and readies its voices, scene by scene. */
  private stageChapter(book: Chapter[], index: number, event: FlowEvent) {
    const next = book[index];
    const slots = { ...IDLE_SLOTS, "scene-1": "drawing", "scene-2": "drawing", "scene-3": "drawing", question: "drawing" } as Record<Slot, SlotStatus>;
    // Voices already here need no waiting, so a chapter seen before opens at once.
    for (const slot of MAIN_SLOTS) {
      const scene = this.state.scenes[next.slotScene[slot] as string];
      if (scene?.lines.every((l) => this.clips.has(this.clipKey(l.id)))) slots[slot] = "ready";
    }
    const ends = next.slotScene["ending-1"] && next.verdict ? next.verdict : null;
    // Each chapter speaks its own language: in co-op, the language of whose turn it is.
    if (next.story.language !== this.state.language) this.versions.clear();
    if (ends) slots["ending-1"] = slots["ending-2"] = "ready";
    // Whatever is playing now must not move the new chapter along.
    this.advanced = true;
    const moved = this.flow(event, {
      book,
      chapter: index,
      story: next.story,
      language: next.story.language,
      slotScene: next.slotScene,
      slots,
      slot: "scene-1",
      ask: 0,
      chosen: null,
      answer: null,
      path: ends,
      outcome: ends ? { verdict: ends, kind: "choice" } : null,
      misses: [],
      judgeError: false,
      choiceOrder: this.shuffled(),
      said: null,
      activeLine: null,
      speaking: null,
    });
    if (!moved) return;
    this.fetchNewcomers(next.story);
    const { signal } = this.session;
    this.enter("scene-1");
    this.pendingScenes++;
    void (async () => {
      try {
        for (const slot of MAIN_SLOTS) {
          const scene = this.state.scenes[next.slotScene[slot] as string];
          const q = next.story.question;
          const lines = slot === "question" ? [...scene.lines, { id: q.reaskId, text: q.reask, who: q.asker }] : scene.lines;
          await this.voice(lines, signal, next.story.language, next.story);
          // The viewer may have moved to another chapter meanwhile.
          if (signal.aborted || this.state.chapter !== index || this.state.slotScene[slot] !== scene.id) return;
          if (this.state.slots[slot] === "drawing") this.setSlot(slot, "ready");
          if (this.waitingFor === slot) this.enter(slot);
          if (slot === "question" && this.chooseAt) {
            this.chooseAt = false;
            this.jump("question");
          }
        }
      } finally {
        this.pendingScenes--;
      }
    })();
  }

  /** Characters and props that first appear in a later chapter are drawn as it opens. */
  private fetchNewcomers(story: Story): Promise<void> {
    const unseen = [...new Set(story.entities.map((m) => m.assetId))].filter((id) => !this.state.assetOrder.includes(id));
    // A saved story already holds its drawings; only the rest need asking for.
    const held = unseen.filter((id) => this.assets[id]);
    if (held.length) this.patch({ assetOrder: [...this.state.assetOrder, ...held], assetStatus: { ...this.state.assetStatus, ...Object.fromEntries(held.map((id) => [id, "ready" as const])) } });
    const fresh = unseen.filter((id) => !this.assets[id]);
    if (!fresh.length) return Promise.resolve();
    this.patch({ assetOrder: [...this.state.assetOrder, ...fresh], assetStatus: { ...this.state.assetStatus, ...Object.fromEntries(fresh.map((id) => [id, "queued" as const])) } });
    const { signal } = this.session;
    return (async () => {
      for (const id of fresh) await this.fetchAsset(id, story, false, signal);
    })().catch(() => undefined);
  }

  /** Back (or forward) to a chapter already reached. */
  openChapter(index: number) {
    const { book, chapter, translating } = this.state;
    if (index === chapter || !book[index] || !this.canReplay || translating) return;
    const here = this.currentChapter(null);
    this.stageChapter(
      book.map((c, i) => (i === chapter ? here : c)),
      index,
      "TO_SCENE",
    );
  }

  private stopThinking() {
    const q = this.timeline.question;
    if (q) this.timeline = { ...this.timeline, question: { ...q, thinkingFrom: undefined } };
  }

  private async loadEndings(verdict: Verdict, signal: AbortSignal) {
    // Another answer means other endings, so the old tiles go back behind the curtain first.
    const slotScene = { ...this.state.slotScene };
    delete slotScene["ending-1"];
    delete slotScene["ending-2"];
    this.patch({ slotScene, outcome: null, slots: { ...this.state.slots, question: "played", "ending-1": "waiting", "ending-2": "waiting" } });

    const code = codeOf(this.state.book.slice(0, this.state.chapter));
    const key = `${code}${verdict[0]}`;
    let pair = this.endings[key];
    // Saved endings are filed by road above; a growing multi-chapter story writes the rest.
    if (!pair && this.still && (this.state.totalChapters === 1 || !this.still.grow)) {
      const scenes = this.still.endings(verdict, this.state.language ?? this.story.language);
      if (scenes.length < 2) throw new ApiError("unavailable", "ending");
      this.learnScenes(scenes);
      pair = [scenes[0].id, scenes[1].id];
    }
    if (!pair && this.state.totalChapters > 1) {
      this.patch({ writing: true });
      const trail = [...code, verdict[0]];
      const c = this.api("chapter", { storyId: this.story.id, language: this.state.language, trail });
      const res = await call(c.path, c.body, ChapterResponse, c.opts);
      if (signal.aborted) return;
      const [one, two] = ENDING_SLOTS.map((s) => res.scenes.find((x) => x.slot === s));
      if (!one || !two) throw new ApiError("bad-response", "chapter", "endings");
      this.learnScenes([one, two]);
      this.patch({ writing: false });
      this.grew = true;
      pair = [one.id, two.id];
    }
    if (pair) {
      await this.voice(
        pair.flatMap((id) => this.state.scenes[id].lines),
        signal,
      );
      if (signal.aborted) return;
      this.endings[key] = pair;
      pair = await this.joinEndings(pair, signal);
      this.patch({
        slotScene: { ...this.state.slotScene, "ending-1": pair[0], "ending-2": pair[1] },
        slots: { ...this.state.slots, "ending-1": "ready", "ending-2": "ready" },
      });
      return;
    }
    const ids = await Promise.all(ENDING_SLOTS.map((s) => this.loadSlot(s, { verdict }, signal)));
    if (!ids[0] || !ids[1]) return;
    this.endings[key] = [ids[0], ids[1]];
    const [one, two] = await this.joinEndings([ids[0], ids[1]], signal);
    this.patch({ slotScene: { ...this.state.slotScene, "ending-1": one, "ending-2": two } });
  }

  /* ---------- saving on this device ---------- */

  /** Finished open stories go to "Recent". Drills, recordings and transcripts never do. */
  private async keepStory() {
    const { origin, mode, outcome, language } = this.state;
    if (mode !== "open" || !language || !outcome) return;
    // A saved story that grew a new branch keeps it.
    if (origin === "replay") {
      if (this.grew && this.recordId) await this.writeRecord(this.recordId);
      return;
    }
    if (origin !== "live") return;
    const { signal } = this.session;
    this.savedId ??= `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    await this.writeRecord(this.savedId);
    const missing = other(outcome.verdict);
    // A longer story keeps the roads that were taken.
    if (signal.aborted || this.state.totalChapters > 1 || this.endings[missing[0]]) return;
    // Fetch the road not taken as well, so a replay can go either way offline.
    try {
      const scenes = await Promise.all(ENDING_SLOTS.map((s) => this.fetchScene(s, missing, signal, true)));
      if (signal.aborted || this.state.language !== language) return;
      this.learnScenes(scenes);
      await this.voice(
        scenes.flatMap((s) => s.lines),
        signal,
        language,
        this.story,
        true,
      );
      if (signal.aborted || this.state.language !== language || !this.savedId) return;
      this.endings[missing[0]] = [scenes[0].id, scenes[1].id];
      await this.writeRecord(this.savedId);
    } catch {
      // The replay then offers only the ending that was seen.
    }
  }

  private async writeRecord(id: string) {
    const { story, scenes, slotScene, language, brief, book, chapter, totalChapters, aspect, length, projectName, journey, decisions } = this.state;
    const main = MAIN_SLOTS.map((s) => scenes[slotScene[s] ?? ""]);
    if (!story || !language || main.some((s) => !s)) return;
    const road = codeOf(book.slice(0, chapter));
    const step = book[chapter]?.step ?? this.state.outcome?.verdict[0] ?? "s";
    const pick = (v: Verdict) => this.endings[verdictOfStep(step) === v ? road + step : road + v[0]]?.map((sid) => scenes[sid]);
    const endings = { safe: pick("safe"), unsafe: pick("unsafe") };
    const earlier = book.slice(0, chapter).map((c) => ({ code: c.code, story: c.story, scenes: MAIN_SLOTS.map((s) => scenes[c.slotScene[s] ?? ""]), verdict: c.verdict as Verdict }));
    if (earlier.some((c) => c.scenes.some((s) => !s))) return;
    // Every branch explored, for the story map.
    const chapters = [...this.shelf.values()]
      .map((c) => ({ code: c.code, story: c.story, scenes: MAIN_SLOTS.map((s) => scenes[c.slotScene[s] ?? ""]) }))
      .filter((c) => c.scenes.every(Boolean))
      .slice(0, 40);
    const paths = Object.fromEntries(
      Object.entries(this.endings).flatMap(([path, pair]) => {
        const found = pair?.map((sid) => scenes[sid]);
        return found?.every(Boolean) ? [[path, found]] : [];
      }),
    );
    const audio: Record<string, ArrayBuffer> = { ...this.savedAudio };
    const collect = (list: SpokenLine[], lang: Lang) => {
      for (const l of list) {
        // Saved stories keep the standard voices only, so deleting a cloned voice leaves no copy behind.
        const data = this.clips.get(`${lang}:${l.id}`)?.data;
        if (data) audio[l.id] = data;
      }
    };
    for (const c of chapters) collect([...c.scenes.flatMap((s) => s.lines), { id: c.story.question.reaskId, text: c.story.question.reask, who: c.story.question.asker }], c.story.language);
    collect([...main, ...(endings.safe ?? []), ...(endings.unsafe ?? [])].flatMap((s) => this.linesOf(s)), language);
    for (const pair of Object.values(paths)) collect(pair.flatMap((s) => s.lines), language);
    // Only what kept roads use.
    const used = new Set([story, ...earlier.map((c) => c.story), ...chapters.map((c) => c.story)].flatMap((st) => st.entities.map((e) => e.assetId)));
    const assets = Object.values(this.assets)
      .flatMap((a) => (a && used.has(a.asset.id) ? [a.asset] : []))
      .slice(0, 60);
    const sealed = sessionOf(story.id);
    const coop = this.state.coop;
    const map = { journey, decisions, chapters, endings: paths, last: road + step, ...(sealed ? { sealed } : {}), ...(coop ? { coop } : {}) };
    const setup = { aspect, length, ...(projectName ? { name: projectName } : {}), ...(totalChapters > 1 ? { earlier } : {}), map };
    await saveRecent({ id, savedAt: Date.now(), sample: Boolean(brief?.sample), story, scenes: main, endings, assets, audio, ...setup }, this.thumbnail(story, main[0]));
  }

  private thumbnail(story: Story, scene: Scene): string {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 144;
      canvas.height = 96;
      const ctx = canvas.getContext("2d", LASTING);
      if (!ctx) return "";
      drawWide(ctx, story, this.assets, stillTimeline(scene, story), 1, { x: 180, y: 226, h: 330 });
      return canvas.toDataURL("image/webp", 0.8);
    } catch {
      return "";
    }
  }

  /* ---------- controls ---------- */

  togglePlay() {
    if (this.restartOnResume && this.state.paused) {
      this.restartOnResume = false;
      this.jump(this.state.slot);
      return;
    }
    if (this.state.needsTap) return this.tapToPlay();
    if (this.state.paused) {
      this.player.resume();
      this.patch({ paused: false });
    } else {
      this.player.pause();
      this.patch({ paused: true });
    }
  }
  tapToPlay() {
    void this.player.unlock();
    this.patch({ needsTap: false });
  }
  toggleMute() {
    settings.set({ sound: this.state.muted });
  }
  toggleCaptions() {
    settings.set({ captions: !this.state.captions });
  }
  get canReplay() {
    const { phase } = this.state;
    return !isLoading(phase) && phase !== "judging" && phase !== "home" && phase !== "recording" && phase !== "typing";
  }
  /** Something is moving that could be paused. */
  get canPause() {
    return ["playing", "question", "ending"].includes(this.state.phase);
  }
  /** Stories saved on this device exist in one language. Everything else can switch. */
  get canSwitch() {
    return this.canReplay && !this.state.translating && (!this.still || this.still.translate !== null);
  }
  replayScene() {
    if (this.canReplay && !this.state.holding) this.jump(this.state.slot);
  }
  jump(slot: Slot) {
    const status = this.state.slots[slot];
    if (!this.canReplay || !["ready", "playing", "played"].includes(status)) return;
    // An ending already judged can be re-entered from anywhere in the story.
    const revisit = this.state.outcome && this.state.phase !== "ending" && this.state.phase !== "done";
    const event: FlowEvent = slot === "question" ? "TO_QUESTION" : slot.startsWith("ending") ? (revisit ? "REVISIT_ENDING" : "TO_ENDING") : "TO_SCENE";
    if (slot === "question") {
      if (this.state.phase === "playing") {
        this.enter("question");
        return;
      }
      if (!this.flow(event, { ask: this.state.ask === 2 ? 2 : 0, chosen: null, answer: null, judgeError: false })) return;
    } else if (!this.flow(event)) return;
    this.enter(slot);
  }
  /** From the first scene, with the same drawings. The question is asked afresh. */
  watchAgain() {
    if (this.state.totalChapters > 1 && this.state.chapter > 0) return this.openChapter(0);
    if (!this.flow("TO_SCENE", { ask: 0, chosen: null, answer: null, outcome: null, path: null, misses: [], judgeError: false })) return;
    // A drill run again starts with a clean sheet.
    if (this.state.mode === "drill") this.patch({ decisions: [] });
    this.patch({ slots: { ...this.state.slots, "scene-2": "ready", "scene-3": "ready", question: "ready", "ending-1": "waiting", "ending-2": "waiting" } });
    this.enter("scene-1");
  }

  /* ---------- project ---------- */

  /** The saved record behind the story on stage, if there is one. */
  private get recordId(): string | null {
    return this.state.origin === "replay" ? (this.home?.slice("/story/".length) ?? null) : this.savedId;
  }

  /** An empty name goes back to the story's own title. */
  rename(raw: string) {
    const projectName = cleanName(raw) || null;
    this.patch({ projectName });
    const pre = this.timeline.prelude;
    const title = titleOf(this.state);
    if (pre?.title && title) this.timeline = { ...this.timeline, prelude: { ...pre, title } };
    if (this.state.origin === "showcase" && this.home) saveShowcaseName(this.home.slice("/showcase/".length), projectName);
    else if (this.recordId) void updateRecent(this.recordId, { name: projectName });
  }

  /** From the Recent list, where the story may or may not be the one on stage. */
  renameRecord(id: string, raw: string) {
    if (this.state.phase !== "home" && this.recordId === id) this.rename(raw);
    else void updateRecent(id, { name: cleanName(raw) || null });
  }

  setAspect(aspect: AspectId) {
    rememberAspect(aspect);
    if (aspect === this.state.aspect) return;
    this.patch({ aspect });
    clearLayoutCache();
    this.timeline = { ...this.timeline, ...this.look() };
    if (this.recordId) void updateRecent(this.recordId, { aspect });
  }

  /* ---------- journey, twists and drawings ---------- */

  /** Records what was chosen at the fork on stage. */
  private decide(step: string, kind: ChoiceKind, label: string, rating: Rating, said?: string) {
    const { book, chapter, decisions, journey, coop, totalChapters } = this.state;
    const code = codeOf(book.slice(0, chapter));
    const q = this.story.question;
    const entry: Decision = {
      code,
      step,
      kind,
      question: q.text,
      label,
      other: verdictOfStep(step) === "safe" ? q.unsafeLabel : q.safeLabel,
      rating,
      lang: this.story.language,
      ...(said ? { said } : {}),
      ...(this.state.mode === "drill" ? { ruleId: this.state.scenes[this.state.slotScene.question ?? ""]?.sourcePath } : {}),
      ...(coop ? { player: coop.players[turnOf(chapter, totalChapters)].name } : {}),
    };
    this.patch({
      // A new choice here replaces whatever came after this point.
      decisions: [...decisions.filter((d) => d.code.length < code.length), entry],
      sketched: this.state.sketched.filter((d) => d.code.length < code.length),
      journey: { ...journey, forks: { ...journey.forks, [code]: forkOf(this.story) }, taken: { ...journey.taken, [code + step]: { label, kind } } },
    });
  }

  private rememberFork() {
    const { book, chapter, journey } = this.state;
    const code = codeOf(book.slice(0, chapter));
    this.shelf.set(code, { ...this.currentChapter(null), code });
    if (!journey.forks[code]) this.patch({ journey: { ...journey, forks: { ...journey.forks, [code]: forkOf(this.story) } } });
  }

  private rememberEnding() {
    const { book, chapter, journey, answer } = this.state;
    const step = book[chapter]?.step ?? (answer && answer.verdict !== "unclear" ? answer.verdict[0] : null);
    if (!step) return;
    const path = codeOf(book.slice(0, chapter)) + step;
    this.savedRoad = path;
    if (!journey.finished.includes(path)) this.patch({ journey: { ...journey, finished: [...journey.finished, path] } });
  }

  private pastJourney(book: Chapter[]): Journey {
    const journey: Journey = { ...NO_JOURNEY, forks: {}, taken: {}, finished: [] };
    for (const c of book) {
      journey.forks[c.code] = forkOf(c.story);
      if (c.step && c.verdict) journey.taken[c.code + c.step] = { label: c.verdict === "safe" ? c.story.question.safeLabel : c.story.question.unsafeLabel, kind: "choice" };
    }
    return journey;
  }

  /** The listener's own words for a fork, when they did not use a button. */
  private ownWords(code: string): string | undefined {
    const d = this.state.decisions.find((x) => x.code === code);
    return d && d.kind !== "choice" ? d.label : undefined;
  }

  private syncAmbience(speaking: boolean) {
    const s = settings.get();
    const { phase, paused } = this.state;
    const on = s.sound && s.ambience && !paused && !this.hushed && !this.timeline.prelude && ["playing", "question", "answering", "judging", "ending", "done"].includes(phase);
    this.ambience.set(this.player.shared(), this.timeline.mood ?? null, on);
    this.ambience.duck(speaking);
  }
  hush(on: boolean) {
    this.hushed = on;
  }

  /** A new twist can be written: a live story, or a saved one that was live. */
  get canTwist(): boolean {
    const { origin, brief, online, story } = this.state;
    if (!story || !online) return false;
    if (origin === "live") return !brief?.sample;
    return origin === "replay" && Boolean(this.still?.grow);
  }

  private twistForm(action: string): FormData {
    const { book, chapter, language } = this.state;
    const form = new FormData();
    form.set("action", action);
    form.set("storyId", this.story.id);
    form.set("language", String(language));
    form.set("road", codeOf(book.slice(0, chapter)));
    return form;
  }

  /** Empty when nothing usable was heard. Null when listening is not possible right now. */
  async hearTwist(audio: Blob): Promise<string | null> {
    const form = this.twistForm("hear");
    form.set("audio", audio, audio.type.includes("mp4") ? "twist.m4a" : "twist.webm");
    try {
      const c = this.api("twist", form);
      return (await call(c.path, c.body, HeardResponse, c.opts)).text;
    } catch (e) {
      if (!this.session.signal.aborted) this.explain(e);
      return null;
    }
  }

  /** Co-op recap in the next player's language. Empty when it cannot be translated. */
  async bridge(text: string, from: Lang): Promise<string> {
    if (!this.canTwist) return "";
    const form = this.twistForm("bridge");
    form.set("text", text);
    form.set("from", from);
    try {
      return (await call("twist", form, HeardResponse, { signal: this.session.signal, timeoutMs: 8000 })).text;
    } catch {
      return "";
    }
  }

  async guessDrawing(png: Blob): Promise<string> {
    if (!this.canTwist) return "";
    const form = this.twistForm("guess");
    form.set("image", png, "doodle.png");
    try {
      return (await call("twist", form, HeardResponse, { signal: this.session.signal, timeoutMs: 8000 })).text;
    } catch {
      return "";
    }
  }

  /** The listener's own twist, in words or as a drawing. */
  async submitTwist(input: { text: string } | { sketch: Asset; name: string }): Promise<"ok" | "local" | "unsuitable" | "unanswered" | "failed"> {
    if (this.state.translating) return "failed";
    if (this.state.phase === "question") this.flow("LISTEN");
    if (this.state.phase !== "answering") return "failed";
    const sketch = "sketch" in input ? input : null;
    if (!this.canTwist) {
      if (!sketch) return "failed";
      // Kept on this device and added to whatever happens after the choice.
      this.pendingDoodle = { asset: sketch.sketch, name: sketch.name };
      this.patch({ doodled: sketch.name || "drawing" });
      return "local";
    }
    if (!this.flow("JUDGE", { answer: null, chosen: null, judgeError: false })) return "failed";
    const { signal } = this.session;
    const t = this.player.now();
    if (this.timeline.question) this.timeline = { ...this.timeline, question: { ...this.timeline.question, thinkingFrom: t } };
    try {
      const { book, chapter, coop, totalChapters } = this.state;
      const road = codeOf(book.slice(0, chapter));
      const last = chapter >= totalChapters - 1;
      const form = this.twistForm("write");
      if (!last && coop) form.set("language", coop.players[turnOf(chapter + 1, totalChapters)].lang);
      if (sketch) form.set("drawing", sketch.name);
      else form.set("text", (input as { text: string }).text);
      this.patch({ writing: true });
      const c = this.api("twist", form);
      const res = await call(c.path, c.body, TwistResponse, { ...c.opts, timeoutMs: 90_000 });
      if (signal.aborted) return "failed";
      if (res.status === "unanswered") {
        this.patch({ writing: false, misses: [...this.state.misses, (input as { text: string }).text] });
        this.stopThinking();
        this.flow("JUDGE_FAILED", { chosen: null, answer: null });
        return "unanswered";
      }
      if (res.status === "unsuitable") {
        this.patch({ writing: false });
        this.stopThinking();
        this.flow("JUDGE_FAILED", { chosen: null, answer: null });
        return "unsuitable";
      }
      const code = road + res.step;
      let scenes = res.scenes;
      if (sketch) {
        const asset = this.addSketch({ ...sketch.sketch, id: `doodle-${code}` });
        scenes = scenes.map((s) => (s.slot === "question" ? s : placeDoodle(s, asset, asset.id)));
      }
      const merged: Story = { ...this.story, entities: uniqueById([...res.story.entities, ...this.story.entities]).slice(0, 18) };
      this.learnScenes(scenes, res.last ? merged : res.story);
      this.grew = true;
      const label = sketch ? sketch.name || WORDS[this.story.language].thing : (input as { text: string }).text;
      this.decide(res.step, sketch ? "drawing" : "twist", label, this.state.mode === "drill" ? res.rating : ratingOf(res.verdict));
      this.patch({ answer: { verdict: res.verdict, heardEnglish: null } });
      // Give newcomers a moment to be drawn, so they appear as the twist happens.
      await within(this.fetchNewcomers(res.story), 9000, undefined);
      if (signal.aborted) return "failed";
      if (!res.last) {
        const done = this.currentChapter(res.verdict, res.step);
        const next: Chapter = { code, story: res.story, slotScene: Object.fromEntries(scenes.map((s) => [s.slot, s.id])), verdict: null };
        this.shelf.set(done.code, done);
        this.shelf.set(code, next);
        await loadStageFont(next.story.language, next.story.title + next.story.question.text);
        if (signal.aborted) return "failed";
        this.stopThinking();
        this.hearSlots(MAIN_SLOTS.length);
        this.patch({ writing: false });
        this.stageChapter([...book.slice(0, chapter), done, next], chapter + 1, "NEXT_ACT");
        return "ok";
      }
      const pair: [string, string] = [scenes[0].id, scenes[1].id];
      this.patch({ story: merged });
      await this.voice(
        scenes.flatMap((s) => s.lines),
        signal,
      );
      if (signal.aborted) return "failed";
      this.endings[code] = pair;
      this.stopThinking();
      this.patch({
        writing: false,
        slotScene: { ...this.state.slotScene, "ending-1": pair[0], "ending-2": pair[1] },
        slots: { ...this.state.slots, question: "played", "ending-1": "ready", "ending-2": "ready" },
      });
      this.keepChapter(res.verdict, res.step);
      this.flow("RESOLVE", { path: null, outcome: { verdict: res.verdict, kind: "twist" } });
      this.enter("ending-1");
      return "ok";
    } catch (e) {
      if (signal.aborted) return "failed";
      this.stopThinking();
      this.patch({ writing: false });
      if (e instanceof ApiError && e.kind === "quota") this.showcaseMode();
      else {
        this.flow("JUDGE_FAILED", { chosen: null, answer: null, judgeError: true });
        this.explain(e);
      }
      return "failed";
    }
  }

  private addSketch(asset: Asset): Asset {
    this.assets = { ...this.assets, [asset.id]: prepareAsset(asset) };
    this.patch({
      assetOrder: [...this.state.assetOrder.filter((a) => a !== asset.id), asset.id],
      assetStatus: { ...this.state.assetStatus, [asset.id]: "ready" },
      assetTick: this.state.assetTick + 1,
    });
    return asset;
  }

  /** Adds a waiting sketch to scenes on this device. The originals stay untouched. */
  private dressLocally(ids: string[], story: Story): { story: Story; ids: string[] } {
    const waiting = this.pendingDoodle;
    if (!waiting) return { story, ids };
    this.pendingDoodle = null;
    const asset = this.addSketch({ ...waiting.asset, id: `doodle-l${this.localDoodles.size + 1}` });
    const out = withDoodle(story, ids.map((id) => this.state.scenes[id]), asset, waiting.name);
    out.scenes.forEach((s, i) => this.localDoodles.set(s.id, { baseId: ids[i], asset, name: waiting.name, say: i === 0 }));
    this.learnScenes(out.scenes, out.story);
    const { book, chapter, coop, totalChapters, sketched } = this.state;
    const mine = { code: codeOf(book.slice(0, chapter)), name: waiting.name, ...(coop ? { player: coop.players[turnOf(chapter, totalChapters)].name } : {}) };
    this.patch({ doodled: null, sketched: [...sketched, mine] });
    return { story: out.story, ids: out.scenes.map((s) => s.id) };
  }

  private async joinEndings(pair: [string, string], signal: AbortSignal): Promise<[string, string]> {
    if (!this.pendingDoodle) return pair;
    const out = this.dressLocally(pair, this.story);
    this.patch({ story: out.story });
    await this.voice(
      out.ids.flatMap((id) => this.state.scenes[id].lines),
      signal,
    );
    return [out.ids[0], out.ids[1]];
  }

  private joinPending(next: Chapter) {
    const first = next.slotScene["scene-1"];
    if (!this.pendingDoodle || !first) return;
    const out = this.dressLocally([first], next.story);
    next.story = out.story;
    next.slotScene = { ...next.slotScene, "scene-1": out.ids[0] };
  }

  /** A translated cast list from a finished story does not know this device's drawings. */
  private withDrawings(story: Story): Story {
    const mine = [...this.localDoodles.values()].map((d) => doodleEntity(story, d.asset.id, d.name));
    return mine.length ? { ...story, entities: uniqueById([...mine, ...story.entities]).slice(0, 18) } : story;
  }

  /** After a language switch: put drawings back where they were. */
  private redress(scenes: Record<string, Scene>, story: Story): Record<string, Scene> {
    for (const [id, d] of this.localDoodles) {
      const base = scenes[d.baseId];
      if (base) scenes[id] = { ...withDoodle(story, [base], d.asset, d.name, d.say).scenes[0], id };
    }
    for (const [id, scene] of Object.entries(scenes)) {
      for (const p of scene.place) {
        const asset = p.ref.startsWith("doodle-") ? this.assets[p.ref]?.asset : undefined;
        if (asset && !this.localDoodles.has(id) && scene.slot !== "question") scenes[id] = placeDoodle(scenes[id], asset, p.ref);
      }
    }
    return scenes;
  }

  /** From the story map: go back to a fork and choose again, or watch from there. */
  replayFrom(code: string, choose: boolean) {
    if (!this.canReplay || this.state.translating || this.state.phase === "judging") return;
    const book: Chapter[] = [];
    for (let i = 0; i <= code.length; i++) {
      const held = this.shelf.get(code.slice(0, i));
      if (!held) return;
      const step = i < code.length ? code[i] : undefined;
      book.push({ ...held, step, verdict: step ? verdictOfStep(step) : null });
    }
    this.pendingDoodle = null;
    // A short story has one chapter, and the one on stage is in the current language with its whole cast.
    if (this.state.totalChapters === 1) book[0] = { ...book[0], story: this.story };
    const before = <T extends { code: string }>(list: T[]) => list.filter((d) => d.code.length < code.length);
    this.patch({ decisions: before(this.state.decisions), sketched: before(this.state.sketched), doodled: null });
    this.chooseAt = choose;
    this.stageChapter(book, code.length, "TO_SCENE");
    if (choose && this.chooseAt && this.state.slots.question === "ready") {
      this.chooseAt = false;
      this.jump("question");
    }
  }

  retryDrill() {
    this.patch({ decisions: [], sketched: [] });
    this.watchAgain();
  }

  /** The whole road in story order. Null until there is an ending to show. */
  comic(): ComicData | null {
    const { story, scenes, slotScene, book, chapter, totalChapters, mode, coop, origin } = this.state;
    if (!story) return null;
    const build = (road: Chapter[], endIds: (string | undefined)[]): ComicData | null => {
      const ends = endIds.map((id) => scenes[id ?? ""]).filter(Boolean);
      if (ends.length < 2 || road.length < totalChapters) return null;
      const chapters: ComicData["chapters"] = road.map((c, i) => ({
        story: c.story,
        scenes: MAIN_SLOTS.map((s) => scenes[c.slotScene[s] ?? ""]).filter(Boolean),
        turn: this.state.decisions.find((d) => d.code === codeOf(road.slice(0, i))),
      }));
      chapters[chapters.length - 1].scenes.push(...ends);
      return { title: titleOf(this.state) ?? story.title, mode, coop, chapters, assets: this.assets };
    };
    const onStage = [...(totalChapters > 1 ? book.slice(0, chapter) : []), { ...this.currentChapter(null), story }];
    const now = build(onStage, ENDING_SLOTS.map((s) => slotScene[s]));
    if (now || origin !== "replay" || this.savedRoad.length !== totalChapters) return now;
    // A saved story that has not been replayed yet still has the road it took.
    const saved: Chapter[] = [];
    for (let i = 0; i < totalChapters; i++) {
      const held = this.shelf.get(this.savedRoad.slice(0, i));
      if (!held) return null;
      saved.push({ ...held, step: this.savedRoad[i] });
    }
    return build(saved, this.endings[this.savedRoad] ?? []);
  }

  /* ---------- transcript ---------- */

  private hear(keys: string[]) {
    const fresh = keys.filter((k) => !this.state.heard[k]);
    if (fresh.length) this.patch({ heard: { ...this.state.heard, ...Object.fromEntries(fresh.map((k) => [k, true as const])) } });
  }

  /** Marks every line of the first `count` scenes as reached. */
  private hearSlots(count: number) {
    const { slotScene, scenes } = this.state;
    this.hear(
      SLOTS.slice(0, count).flatMap((slot) => {
        const scene = scenes[slotScene[slot] ?? ""];
        return scene ? scene.lines.map((l) => heardKey(scene.id, l.id)) : [];
      }),
    );
  }

  /** Takes the player to a line that has already been revealed in the transcript. */
  seekLine(slot: Slot, lineId: string, chapter = this.state.chapter) {
    if (!this.canReplay || this.state.translating || this.state.error) return;
    // A line from another chapter opens that chapter first.
    if (chapter !== this.state.chapter) this.openChapter(chapter);
    const scene = this.state.scenes[this.state.slotScene[slot] ?? ""];
    if (!scene) return;
    if (slot === "question") {
      // Already asking: nothing to move, and the choice stays on screen.
      if (this.state.slot === "question" && this.state.phase !== "playing") return;
      this.jump(slot);
      return;
    }
    if (slot.startsWith("ending")) {
      const { path, slots, slotScene } = this.state;
      if (!path || !slotScene["ending-1"] || !slotScene["ending-2"]) return;
      const ready = (s: Slot) => (slots[s] === "waiting" ? "ready" : slots[s]);
      const moved = this.flow("REVISIT_ENDING", {
        answer: this.state.answer?.verdict === path ? this.state.answer : { verdict: path, heardEnglish: null },
        chosen: path,
        slots: { ...slots, "ending-1": ready("ending-1"), "ending-2": ready("ending-2") },
      });
      if (!moved) return;
      this.enter(slot);
    } else this.jump(slot);
    if (this.state.slot !== slot || this.state.holding || this.state.needsTap) return;
    const line = this.timeline.lines.find((l) => l.id === lineId);
    // The first line starts with the scene. Later ones start a breath early.
    if (!line || line === this.timeline.lines[0]) return;
    this.player.play(
      this.timeline,
      Object.fromEntries(this.timeline.lines.map((l) => [l.id, this.clipFor(l.id)])),
      Math.max(0, line.startMs - 60),
    );
  }

  /** Everything an export needs, frozen at this moment. Null until the story is complete. */
  exportSnapshot(): ExportSnapshot | null {
    const { story, language, mode, outcome, scenes, slotScene, brief, book, chapter, totalChapters, aspect } = this.state;
    if (exportBlock(this.state) || !story || !language || !outcome) return null;
    const last = SLOTS.map((slot) => ({ slot, scene: scenes[slotScene[slot] as string] }));
    const parts: ExportSnapshot["parts"] =
      totalChapters > 1
        ? [
            ...book.slice(0, chapter).flatMap((c, i) => MAIN_SLOTS.map((slot) => ({ slot, scene: scenes[c.slotScene[slot] as string], chapter: i, question: c.story.question, verdict: c.verdict as Verdict, label: this.ownWords(c.code) }))),
            ...last.map((p) => ({ ...p, chapter, question: story.question, verdict: outcome.verdict, label: this.ownWords(codeOf(book.slice(0, chapter))) })),
          ]
        : last.map((p) => ({ ...p, label: this.ownWords("") }));
    const clips: Record<string, Clip> = {};
    for (const { scene, chapter: at = chapter } of parts as { scene: Scene; chapter?: number }[]) {
      for (const line of scene.lines) {
        const clip = this.clipFor(line.id, language) ?? this.clipFor(line.id, book[at]?.story.language ?? language);
        if (clip) clips[line.id] = clip;
      }
    }
    return {
      story,
      language,
      mode,
      aspect,
      verdict: outcome.verdict,
      title: titleOf(this.state) ?? story.title,
      brief: brief?.brief ?? story.brief,
      parts,
      clips,
      assets: { ...this.assets, ...Object.fromEntries(this.lateRepairs) },
    };
  }

  /* ---------- language ---------- */

  async setLanguage(lang: Lang) {
    const from = this.state.language;
    if (!from || lang === from || !this.state.story || !this.canSwitch) return;
    const { signal } = this.session;
    this.versions.set(from, { story: this.story, scenes: this.state.scenes, chapters: this.state.book.map((c, i) => (i === this.state.chapter ? this.story : c.story)) });
    this.patch({ translating: lang });
    // The server only knows its own scenes; an armed whisper is woven again afterwards.
    this.unweave();
    try {
      for (;;) {
        // Scenes still being written would otherwise be dropped, or stay in the old language.
        while (this.pendingScenes > 0 && !this.state.error) await delay(200, signal);
        if (signal.aborted) return;
        if (this.state.error) return this.patch({ translating: null });
        // Scenes this device dressed with a drawing are rebuilt from their originals.
        const wanted = Object.keys(this.state.scenes).filter((id) => !this.localDoodles.has(id));
        if (this.state.coop) this.versions.clear();
        let next = this.versions.get(lang);
        const onStage = this.state.totalChapters > 1 ? this.state.book.map((c) => c.code) : [];
        const codes = this.state.totalChapters > 1 ? [...new Set([...onStage, ...this.shelf.keys()])] : [];
        if (!next || wanted.some((id) => !next?.scenes[id]) || (next.chapters?.length ?? 0) < codes.length) {
          if (this.still) {
            if (!this.still.translate) throw new ApiError("unavailable", "translate");
            next = this.still.translate(lang);
          } else {
            const chaptered = codes.length ? { chapter: onStage[this.state.chapter], chapters: codes } : {};
            const c = this.api("translate", { storyId: this.story.id, language: lang, sceneIds: wanted, ...chaptered });
            const res = await call(c.path, c.body, TranslateResponse, c.opts);
            const scenes = Object.fromEntries(res.scenes.map((s) => [s.id, s]));
            // Later chapters bring newcomers, so scenes are checked against everyone met in any of them.
            const everyone = [res.story, ...(res.chapters ?? [])].flatMap((c) => c.entities);
            const cast = { ...res.story, entities: everyone.filter((e, i) => everyone.findIndex((o) => o.id === e.id) === i) };
            const bad = [...checkStoryRefs(res.story), ...res.scenes.flatMap((s) => checkSceneRefs(cast, s))];
            if (bad.length || wanted.some((id) => !scenes[id])) throw new ApiError("bad-response", "translate", bad[0]);
            // Aligned with the road on stage first, then every other explored chapter.
            next = { story: res.story, scenes, chapters: res.chapters };
          }
        }
        if (signal.aborted) return;
        const v = next;
        const lines = wanted.flatMap((id) => v.scenes[id]?.lines ?? []);
        const q = v.story.question;
        await Promise.all([
          loadStageFont(lang, v.story.title + v.story.question.text),
          this.voice([...lines, { id: q.reaskId, text: q.reask, who: q.asker }], signal, lang, v.story),
        ]);
        if (signal.aborted) return;
        // A scene that arrived while we were translating must be translated too.
        if (this.pendingScenes > 0 || Object.keys(this.state.scenes).some((id) => !wanted.includes(id) && !this.localDoodles.has(id))) continue;
        this.versions.set(lang, v);
        clearLayoutCache();
        for (const c of v.chapters ?? []) {
          const code = codes.find((x) => c.question.reaskId === (x ? `p${x}-re` : "re"));
          const held = code === undefined ? undefined : this.shelf.get(code);
          if (held) this.shelf.set(held.code, { ...held, story: c });
        }
        this.patch({
          translating: null,
          language: lang,
          story: this.withDrawings((this.state.totalChapters > 1 && v.chapters?.[this.state.chapter]) || v.story),
          book: this.state.book.map((c, i) => ({ ...c, story: v.chapters?.[i] ?? c.story })),
          scenes: this.redress(Object.fromEntries(wanted.map((id) => [id, v.scenes[id]])), v.story),
          brief: this.state.brief ? { ...this.state.brief, title: v.story.title, brief: v.story.brief } : null,
        });
        break;
      }
      if (this.state.mode === "drill" && this.state.origin === "live") {
        this.leads.clear();
        void this.loadIntros(this.story, signal);
      }
      if (this.state.phase === "judging") return;
      if (this.state.phase === "done") this.flow("TO_ENDING");
      else if (this.state.phase === "answering") this.flow("TO_QUESTION");
      this.enter(this.state.slot);
    } catch (e) {
      if (signal.aborted) return;
      // The story carries on in the language it is already in.
      if (e instanceof ApiError && e.kind === "quota") {
        this.patch({ translating: null, exhausted: true, remaining: 0 });
        this.toast(S.composer.usedUp);
        return;
      }
      this.patch({ translating: null });
      this.toast(S.toast.translate, "error");
    }
  }

  /* ---------- finished stories: no API calls ---------- */

  private file(url: string): Promise<ArrayBuffer | null> {
    let job = this.raw.get(url);
    if (!job) {
      job = fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .catch(() => {
          this.raw.delete(url);
          return null;
        });
      this.raw.set(url, job);
    }
    return job;
  }

  /** Keeps every showcase playable after the network goes away. */
  async preloadShowcases(list: Showcase[]) {
    const net = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (net?.saveData) return;
    // Switching language with the network off needs that script's font already here.
    await Promise.all(LANG_CODES.map((lang) => loadStageFont(lang, list[0] ? showcaseIn(list[0], lang).story.title : "")));
    for (const s of list) await Promise.all(Object.values(s.audio).map((url) => (url ? this.file(url) : null)));
  }

  async openShowcase(s: Showcase, audioFor: (lineId: string, lang: Lang) => string | null, aspect: AspectId) {
    const still: StillSource = {
      endings: (v, lang) => {
        const { scenes } = showcaseIn(s, lang);
        return [scenes[`${v}1`], scenes[`${v}2`]];
      },
      audio: async (lineId, lang) => {
        const url = audioFor(lineId, lang);
        // A recording that did not ship (or no recording at all in this language)
        // is spoken with the key in use, so a showcase is never silent by accident.
        if (url) {
          const data = await this.file(url);
          if (data) return data;
        }
        return this.speakShowcaseLine(s, lineId, lang);
      },
      translate: (lang) => showcaseIn(s, lang),
    };
    const main = Object.values(s.scenes).filter((c) => (MAIN_SLOTS as readonly Slot[]).includes(c.slot));
    await this.playStill(still, { path: `/showcase/${s.slug}`, origin: "showcase", story: s.story, main, assets: showcaseAssets(s), sample: false, project: { aspect, projectName: showcaseName(s.slug) } });
  }

  /**
   * A showcase line that was never recorded is spoken live, and only when a key is
   * in use: with no key the showcases stay caption-only and make no API calls.
   */
  private async speakShowcaseLine(s: Showcase, lineId: string, lang: Lang): Promise<ArrayBuffer | null> {
    if (!getApiKey() || typeof window === "undefined") return null;
    // ?fixture= and ?sim= rehearsals listen to nothing: they stay caption-only.
    if (/(^|[?&])(fixture|sim)=/.test(window.location.search)) return null;
    const { story, scenes } = showcaseIn(s, lang);
    const text = story.question.reaskId === lineId ? story.question.reask : Object.values(scenes).flatMap((c) => c.lines).find((l) => l.id === lineId)?.text;
    if (!text) return null;
    try {
      const res = await call("tts?live=1", { storyId: s.id, language: lang, lineId, text, speaker: "narrator" }, TtsResponse, { signal: this.session.signal, timeoutMs: 25_000 });
      if (!res.audioBase64) return res.url ? this.file(res.url) : null;
      if (!this.liveNote) {
        this.liveNote = true;
        this.toast(S.toast.liveShowcase);
      }
      const bin = atob(res.audioBase64);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out.buffer;
    } catch {
      return null; // Captions carry the story.
    }
  }

  /** False when there is no such story on this device. */
  async openReplay(id: string): Promise<boolean> {
    const path = `/story/${id}`;
    if (this.state.phase !== "home") this.reset();
    this.home = path;
    const rec: RecentRecord | null = await loadRecent(id);
    if (this.home !== path) return true; // the visitor has already moved on
    if (!rec) return false;
    // A story made live may still grow new branches from its map.
    const grow = !rec.sample && !isFixtureId(rec.story.id);
    if (rec.map?.sealed) restoreSession(rec.story.id, rec.map.sealed);
    const still: StillSource = {
      endings: (v) => rec.endings[v] ?? [],
      audio: (lineId) => {
        const held = rec.audio[lineId];
        if (held || !grow) return Promise.resolve(held ?? null);
        const all = [...(rec.map?.chapters.flatMap((c) => c.scenes) ?? []), ...rec.scenes, ...Object.values(rec.map?.endings ?? {}).flat()];
        const line = all.flatMap((s) => s.lines).find((l) => l.id === lineId);
        return line ? this.requestVoice(line, rec.story, this.state.language ?? rec.story.language, true).catch(() => null) : Promise.resolve(null);
      },
      translate: null,
      grow,
    };
    const assets: AssetMap = Object.fromEntries(rec.assets.map((a) => [a.id, prepareAsset(a)]));
    const earlier = rec.earlier ?? [];
    const slotsOf = (scenes: Scene[]) => Object.fromEntries(scenes.map((s) => [s.slot, s.id]));
    const lastCode = rec.map ? rec.map.last.slice(0, earlier.length) : earlier.map((c) => c.verdict[0]).join("");
    const book: Chapter[] = [
      ...earlier.map((c, i) => ({ code: c.code, story: c.story, slotScene: slotsOf(c.scenes), verdict: c.verdict, step: lastCode[i] })),
      { code: lastCode, story: rec.story, slotScene: slotsOf(rec.scenes), verdict: null },
    ];
    const chapters = earlier.length ? { totalChapters: earlier.length + 1, book } : {};
    await this.playStill(still, {
      path,
      origin: "replay",
      story: earlier[0]?.story ?? rec.story,
      main: earlier[0]?.scenes ?? rec.scenes,
      extra: [...(earlier.length ? [...earlier.slice(1).flatMap((c) => c.scenes), ...rec.scenes] : []), ...(rec.map?.chapters.flatMap((c) => c.scenes) ?? []), ...Object.values(rec.map?.endings ?? {}).flat()],
      assets,
      sample: rec.sample,
      project: {
        aspect: rec.aspect ?? "9:16",
        length: rec.length ?? "short",
        projectName: rec.name ?? null,
        journey: rec.map?.journey ?? this.pastJourney(book),
        decisions: rec.map?.decisions ?? [],
        coop: rec.map?.coop ?? null,
        ...chapters,
      },
    });
    // playStill starts afresh, so the explored roads are filled in after it.
    if (this.home !== path) return true;
    this.savedAudio = rec.audio;
    for (const c of book) this.shelf.set(c.code, c);
    for (const c of rec.map?.chapters ?? []) this.shelf.set(c.code, { code: c.code, story: c.story, slotScene: slotsOf(c.scenes), verdict: null });
    for (const [p, pair] of Object.entries(rec.map?.endings ?? {})) this.endings[p] = [pair[0].id, pair[1].id];
    this.savedRoad = rec.map?.last ?? `${lastCode}${rec.endings.safe ? "s" : "u"}`;
    for (const v of ["safe", "unsafe"] as const) {
      const pair = rec.endings[v];
      if (pair && !rec.map) this.endings[`${lastCode}${v[0]}`] = [pair[0].id, pair[1].id];
      if (pair && !rec.map) this.patch({ scenes: { ...this.state.scenes, [pair[0].id]: pair[0], [pair[1].id]: pair[1] } });
    }
    return true;
  }

  private async playStill(
    still: StillSource,
    { path, origin, story, main, extra = [], assets, sample, project }: { path: string; origin: Origin; story: Story; main: Scene[]; extra?: Scene[]; assets: AssetMap; sample: boolean; project: Partial<AppState> },
  ) {
    if (this.state.phase !== "home" || this.still) this.reset();
    this.home = path;
    this.still = still;
    const order = [...new Set(story.entities.map((m) => m.assetId))];
    this.flow("OPEN_STILL", {
      origin,
      mode: story.mode,
      story,
      language: story.language,
      brief: { title: story.title, brief: story.brief, sample },
      source: story.mode === "drill" ? SAMPLE_PAGE : null,
      assetOrder: order,
      assetStatus: Object.fromEntries(order.map((a) => [a, assets[a] ? "ready" : "simple"])),
      scenes: Object.fromEntries([...main, ...extra].map((s) => [s.id, s])),
      slotScene: Object.fromEntries(main.map((s) => [s.slot, s.id])),
      slots: { ...IDLE_SLOTS, "scene-1": "drawing", "scene-2": "ready", "scene-3": "ready", question: "ready" },
      choiceOrder: this.shuffled(),
      error: false,
      ...project,
    });
    this.openEmptyStage();
    this.assets = assets;
    this.lastTry = null;
    const { signal } = this.session;
    try {
      await loadStageFont(story.language, story.title);
      if (signal.aborted) return;
      this.showTitle(this.state.projectName ?? story.title, story.brief, story.language);
      await this.voice(
        main.flatMap((s) => this.linesOf(s)),
        signal,
      );
      // Long enough to read the title, short enough not to feel like loading.
      await delay(Math.max(0, 1300 - (performance.now() - this.startedAt)), signal);
      this.setSlot("scene-1", "ready");
      this.flow("PLAY", { curtain: this.state.curtain + 1 });
      this.enter("scene-1");
    } catch (e) {
      this.fail(e);
    }
  }

  /* ---------- failure ---------- */

  get canRetry() {
    return this.lastTry !== null;
  }
  retry() {
    const again = this.lastTry;
    this.reset();
    again?.();
  }

  private explain(e: unknown) {
    const kind = e instanceof ApiError ? e.kind : "network";
    if (kind === "aborted") return;
    this.toast(kind === "bad-request" ? S.toast.bad : kind === "network" ? S.toast.network : S.toast.generic, "error");
  }

  private fail(e: unknown) {
    if (this.session.signal.aborted || (e instanceof ApiError && e.kind === "aborted")) return;
    if (!(e instanceof ApiError)) console.warn("[rangmanch] story stopped:", e);
    const err = e instanceof ApiError ? e : null;
    const kind = err?.kind ?? "network";
    if (kind === "quota") {
      this.showcaseMode();
      return;
    }
    // The key went away, or Sarvam rejected it, while the story was being made.
    // Ask for a working one instead of showing a stuck stage, with the words kept.
    if (kind === "need-key" || err?.detail === "key rejected") {
      this.sendHome(kind === "need-key" ? S.composer.noKey : S.toast.keyRejected);
      // Opens the key dialog, with the words still in the box.
      if (typeof window !== "undefined") window.dispatchEvent(new Event("rm:need-key"));
      return;
    }
    // The server cannot continue this story: it does not know it (sealed under another
    // secret, or the page is older than the deploy). That used to end every step with
    // 422 storyId and the page said the story got stuck. Make it again, once.
    const unknownStory = kind === "lost" || (kind === "bad-request" && err?.detail === "storyId");
    if (unknownStory && this.lastTry && !this.relaunched) {
      const again = this.lastTry;
      this.reset();
      this.relaunched = true;
      this.toast(S.toast.lost);
      again?.();
      return;
    }
    if (unknownStory) this.toast(S.toast.lostAgain, "error");
    else this.explain(e);
    if (this.home === NEW_STORY && location.pathname === STUDIO) {
      // It failed before the stage opened. Stay here, with the words still in the box.
      this.reset(S.composer.unfinished);
      return;
    }
    this.session.abort();
    this.session = new AbortController();
    // The stage stays lit behind the message, and "Try again" resends the idea.
    this.patch({ error: true, holding: false });
  }

  /** No credits left: go home, where the showcases still play and the composer says why. */
  showcaseMode() {
    this.sendHome(null);
    this.patch({ exhausted: true, remaining: 0 });
    this.toast(S.composer.usedUp);
  }

  private mark(what: string) {
    if (!this.startedAt) return;
    console.info(`[rangmanch] ${what}: ${((performance.now() - this.startedAt) / 1000).toFixed(2)}s`);
  }
}

export const engine = new StoryEngine();

export function useApp(): AppState {
  return useSyncExternalStore(engine.subscribe, engine.get, () => initialState);
}
