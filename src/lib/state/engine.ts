import { useSyncExternalStore } from "react";
import { audioUrl, buildStory, fixtureInfo, SAMPLE_PAGE, FIXTURE_IDS, type FixtureId } from "@/fixtures/stories";
import { FIXTURE_ASSETS } from "@/fixtures/assets";
import { ApiError, call, delay, within } from "../api";
import { StagePlayer, type Clip } from "../audio/player";
import {
  AnswerResponse,
  AssetResponse,
  BriefResponse,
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
  type Extraction,
  type Lang,
  type Scene,
  type Slot,
  type Story,
} from "../contracts";
import { loadStageFont, stageFont } from "../fonts";
import { drawAssetSquare } from "../render/draw";
import { clearLayoutCache } from "../render/layout";
import { isDrawable, prepareAsset, SKETCH_MS, type AssetMap, type PreparedAsset } from "../render/sketch";
import { S } from "../strings";
import {
  IDLE_SLOTS,
  initialState,
  reducer,
  type Action,
  type AppState,
  type AssetStatus,
  type FlowEvent,
  type OptionId,
  type SlotStatus,
  type View,
} from "./machine";
import { buildTimeline, lineAt, nextGap, PRESENT, type Timeline } from "./timeline";

const HERO_DEADLINE = 10_000;
const PRELUDE_SCENE: Scene = { id: "prelude", slot: "scene-1", backdrop: "stage", place: [], lines: [], noConsequence: false };
const EMPTY_STORY: Story = {
  id: "empty",
  mode: "open",
  language: "en",
  title: " ",
  brief: " ",
  palette: { primary: "#8B6CF6", secondary: "#F5B942", accent: "#FF8A3D", sky: "#1A141F", ground: "#4A3040", ink: "#241A2B", light: "#FFF8EA" },
  cast: [{ id: "none", name: "-", assetId: "none", hero: false }],
  question: {
    asker: "none",
    lineId: "q",
    text: "-",
    reaskId: "re",
    reask: "-",
    options: [
      { id: "a", label: "-" },
      { id: "b", label: "-" },
    ],
  },
};

interface Version {
  story: Story;
  scenes: Record<string, Scene>;
}

export class StoryEngine {
  private state: AppState = initialState;
  private listeners = new Set<() => void>();
  readonly player = new StagePlayer();

  /** Read by the canvas on every frame. Not part of React state. */
  assets: AssetMap = {};
  timeline: Timeline = this.prelude();

  private session = new AbortController();
  private clips = new Map<string, Clip | null>();
  private raw = new Map<string, Promise<ArrayBuffer | null>>();
  private versions = new Map<Lang, Version>();
  private seen = new Set<string>();
  private lateRepairs = new Map<string, PreparedAsset>();
  private lastLine: string | null = null;
  private advanced = true;
  private waitingFor: Slot | null = null;
  private showcase: FixtureId | null = null;
  private startedAt = 0;
  private soundLogged = true;
  private toastId = 0;
  /** The last request, kept in memory only, so "Try again" can resend it. */
  private lastTry: (() => void) | null = null;

  /* ---------- store ---------- */

  get = () => this.state;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  private dispatch(action: Action): boolean {
    const next = reducer(this.state, action);
    if (next === this.state) return false;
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
    return typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  get story(): Story {
    return this.state.story ?? EMPTY_STORY;
  }

  /* ---------- boot ---------- */

  boot(): () => void {
    const online = () => this.patch({ online: navigator.onLine });
    const hidden = () => {
      if (document.hidden) this.player.pause();
      else if (!this.state.paused) this.player.resume();
    };
    const back = () => {
      const view = (new URLSearchParams(location.search).get("view") ?? "home") as View;
      if (view === "stage") return;
      if (this.state.view === "stage") this.reset(view, false);
      else this.patch({ view });
    };
    online();
    window.addEventListener("online", online);
    window.addEventListener("offline", online);
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("popstate", back);
    const q = new URLSearchParams(location.search).get("view");
    if (q === "drill" || q === "showcases") this.patch({ view: q });
    else if (q === "stage") this.url("home", true);
    const stop = new AbortController();
    void this.loadStatus(stop.signal);
    return () => {
      stop.abort();
      window.removeEventListener("online", online);
      window.removeEventListener("offline", online);
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("popstate", back);
    };
  }

  private async loadStatus(signal: AbortSignal) {
    try {
      const status = await call("status", {}, StatusResponse, { signal });
      this.patch({ status, exhausted: status.quota.left === 0 });
    } catch {
      // The home screen works without it. Limits are enforced by the server.
    }
  }

  private url(view: View, replace = false) {
    const q = new URLSearchParams(location.search);
    if (view === "home") q.delete("view");
    else q.set("view", view);
    const next = `${location.pathname}${q.size ? `?${q}` : ""}`;
    if (next === location.pathname + location.search) return;
    history[replace ? "replaceState" : "pushState"](null, "", next);
  }

  go(view: Exclude<View, "stage">) {
    if (this.state.view === "stage" || this.state.phase !== "home") this.reset(view);
    else {
      this.patch({ view });
      this.url(view);
    }
  }

  openHow(open: boolean) {
    this.patch({ howOpen: open });
    if (open && this.state.view === "stage" && !this.state.paused) this.togglePlay();
  }

  /** Aborts every request, stops audio and clears the stage. */
  reset(view: Exclude<View, "stage"> = "home", push = true, note: string | null = null) {
    this.session.abort();
    this.session = new AbortController();
    this.player.stop();
    this.assets = {};
    this.versions.clear();
    this.seen.clear();
    this.lateRepairs.clear();
    this.clips.clear();
    this.waitingFor = null;
    this.showcase = null;
    this.advanced = true;
    this.lastLine = null;
    this.timeline = this.prelude();
    this.flow("RESET", { view, composerNote: note });
    if (push) this.url(view);
  }

  toast(text: string, tone: "info" | "warn" = "info", seconds?: number) {
    const id = ++this.toastId;
    const until = seconds ? Date.now() + seconds * 1000 : undefined;
    this.patch({ toasts: [...this.state.toasts.filter((t) => t.text !== text).slice(-2), { id, text, tone, until }] });
    setTimeout(() => this.dismiss(id), (seconds ?? 5) * 1000);
  }
  dismiss(id: number) {
    if (this.state.toasts.some((t) => t.id === id)) this.patch({ toasts: this.state.toasts.filter((t) => t.id !== id) });
  }

  private api(path: string, body: Record<string, unknown> | FormData) {
    const signal = this.session.signal;
    const onBusy = (seconds: number) => this.toast("busy", "info", seconds);
    return { path, body, opts: { signal, onBusy } };
  }

  /* ---------- composer ---------- */

  beginRecording() {
    void this.player.unlock();
    return this.flow("TAP_MIC", { composerNote: null });
  }
  micOff() {
    this.flow("MIC_OFF", { composerNote: S.mic.denied });
  }
  startTyping() {
    this.flow("TYPE", { composerNote: null });
  }
  cancelInput(note: string | null = null) {
    this.flow("CANCEL", { composerNote: note });
  }

  /* ---------- live story ---------- */

  async submitIdea(idea: { audio: Blob; hint?: string } | { text: string }) {
    if (!this.flow("SEND", { view: "stage", origin: "live", mode: "open", error: false, composerNote: null, optionOrder: this.shuffled() })) return;
    this.lastTry = () => void this.submitIdea(idea);
    void this.player.unlock();
    this.url("stage");
    this.openEmptyStage();
    const form = new FormData();
    form.set("mode", "open");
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
        this.reset("home", true, S.toast.unsuitable);
        return;
      }
      if (brief.status === "unheard") {
        this.reset("home", true, S.mic.empty);
        return;
      }
      if (this.state.status) this.patch({ status: { ...this.state.status, quota: brief.quota } });
      await loadStageFont(brief.language, brief.title);
      if (signal.aborted) return;
      this.flow("BRIEF_OK", { brief: { title: brief.title, brief: brief.brief, sample: brief.sample }, language: brief.language });
      this.showTitle(brief.title, brief.brief, brief.language);
      await this.runSpine(brief.storyId, brief.language, signal);
    } catch (e) {
      this.fail(e);
    }
  }

  async submitRules(extraction: Extraction) {
    if (!this.flow("SEND_RULES", { view: "stage", origin: "live", mode: "drill", source: extraction, error: false, optionOrder: this.shuffled() })) return;
    this.lastTry = () => void this.submitRules(extraction);
    void this.player.unlock();
    this.url("stage");
    this.openEmptyStage();
    const { signal } = this.session;
    try {
      await this.runSpine(extraction.id, null, signal, extraction.rules.map((r) => r.id));
    } catch (e) {
      this.fail(e);
    }
  }

  private openEmptyStage() {
    this.startedAt = performance.now();
    this.soundLogged = false;
    this.timeline = { ...this.prelude(), reduced: this.reduced };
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
    const c = this.api("spine", { storyId, language, ruleIds });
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
    const heroes = story.cast.filter((m) => m.hero);
    const order = [...new Set([...heroes, ...story.cast.filter((m) => !m.hero)].map((m) => m.assetId))];
    this.flow("SPINE_OK", {
      story,
      mode: story.mode,
      language: story.language,
      brief: this.state.brief ?? { title: story.title, brief: story.brief, sample: Boolean(this.state.source?.sample) },
      assetOrder: order,
      assetStatus: Object.fromEntries(order.map((id) => [id, "queued"])),
      slots: { ...IDLE_SLOTS, "scene-1": "drawing" },
    });
    const xs = heroes.length === 1 ? [180] : heroes.length === 2 ? [114, 250] : [80, 180, 286];
    if (!this.timeline.prelude?.title) this.showTitle(story.title, story.brief, story.language);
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
    const heroJobs = heroes.map((h) => this.fetchAsset(h.assetId, story, true, signal));
    const props = order.filter((id) => !heroes.some((h) => h.assetId === id));
    // Two at a time keeps the queue honest: queued means nobody asked yet.
    const lane = async (ids: string[]) => {
      for (const id of ids) await this.fetchAsset(id, story, false, signal);
    };
    void lane(props.filter((_, i) => i % 2 === 0)).catch(() => undefined);
    void lane(props.filter((_, i) => i % 2 === 1)).catch(() => undefined);

    const first = this.loadSlot("scene-1", { part: "scene-1" }, signal);
    void first
      .then(async () => {
        for (const slot of ["scene-2", "scene-3", "question"] as const) await this.loadSlot(slot, { part: slot }, signal);
      })
      .catch((e) => {
        // Scene 1 reports its own failure below. Later scenes stop the story here.
        if (!signal.aborted && this.state.slots["scene-1"] !== "drawing") this.fail(e);
      });
    await first;
    const heroesIn = Promise.all(heroJobs);
    await Promise.race([heroesIn, delay(Math.max(0, HERO_DEADLINE - (performance.now() - requestedAt)), signal)]);
    if (signal.aborted) return;
    // Let the last hero finish drawing itself before the curtain.
    const lastArrival = Math.max(0, ...Object.values(this.timeline.arrivals).filter((v) => v > 0));
    const left = lastArrival ? lastArrival + SKETCH_MS * 0.8 - this.player.now() : 0;
    if (left > 0 && !this.reduced) await delay(left, signal);
    this.mark("curtain");
    this.lastTry = null;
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

  private async fetchAsset(id: string, story: Story, hero: boolean, signal: AbortSignal) {
    this.setAsset(id, "drawing");
    let prepared: PreparedAsset | null = null;
    for (let attempt = 0; attempt < 2 && !prepared; attempt++) {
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
    const onStage = this.timeline.scene.place.some((q) => this.story.cast.find((m) => m.id === q.ref)?.assetId === id);
    if (onStage) this.seen.add(id);
    this.mark(`drawing: ${id}`);
  }

  private async heroCheck(prepared: PreparedAsset, story: Story, signal: AbortSignal): Promise<boolean> {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 256;
      const ctx = canvas.getContext("2d");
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

  private async loadSlot(slot: Slot, body: { part: string; option?: OptionId }, signal: AbortSignal) {
    this.setSlot(slot, "drawing");
    const story = this.story;
    const c = this.api("scenes", { storyId: story.id, language: this.state.language, ...body });
    const { scenes } = await call(c.path, c.body, ScenesResponse, c.opts);
    if (signal.aborted) return;
    const scene = scenes.find((s) => s.slot === slot);
    if (!scene) throw new ApiError("bad-response", "scenes", slot);
    this.addScenes([scene]);
    await this.voice(this.linesOf(scene), signal);
    if (signal.aborted) return;
    if (this.state.slots[slot] === "drawing") this.setSlot(slot, "ready");
    this.mark(`${slot} ready`);
    if (this.waitingFor === slot) this.enter(slot);
  }

  private addScenes(scenes: Scene[]) {
    const byId = { ...this.state.scenes };
    const slotScene = { ...this.state.slotScene };
    for (const scene of scenes) {
      const bad = checkSceneRefs(this.story, scene);
      if (bad.length) {
        console.warn("[rangmanch] scene has broken references:", bad.join("; "));
        throw new ApiError("bad-response", "scenes", bad[0]);
      }
      byId[scene.id] = scene;
      slotScene[scene.slot] = scene.id;
    }
    this.patch({ scenes: byId, slotScene });
  }

  private linesOf(scene: Scene): { id: string; text: string; who: string }[] {
    const q = this.story.question;
    return scene.slot === "question" ? [...scene.lines, { id: q.reaskId, text: q.reask, who: q.asker }] : scene.lines;
  }

  private clipKey(lineId: string, lang = this.state.language) {
    return `${lang}:${lineId}`;
  }

  private async voice(lines: { id: string; text: string; who: string }[], signal: AbortSignal, lang = this.state.language, story = this.story) {
    await Promise.all(
      lines.map(async (line) => {
        const key = this.clipKey(line.id, lang);
        if (this.clips.get(key)) return;
        let clip: Clip | null = null;
        try {
          const job = this.showcase ? this.showcaseAudio(this.showcase, lang as Lang, line.id) : this.requestVoice(line, story, lang as Lang);
          const data = await within(job, this.showcase ? 6000 : 25_000, null);
          clip = data ? await within(this.player.decode(data), 4000, null) : null;
        } catch (e) {
          if (e instanceof ApiError && e.kind === "aborted") return;
        }
        if (!signal.aborted) this.clips.set(key, clip);
      }),
    );
  }

  private async requestVoice(line: { id: string; text: string; who: string }, story: Story, language: Lang): Promise<ArrayBuffer | null> {
    const c = this.api("tts", { storyId: story.id, language, lineId: line.id, text: line.text, speaker: line.who });
    const res = await call(c.path, c.body, TtsResponse, c.opts);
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
    const clips = Object.fromEntries(scene.lines.map((l) => [l.id, this.clips.get(this.clipKey(l.id)) ?? undefined]));
    const arrivals: Record<string, number> = {};
    let fresh = 0;
    for (const place of [...scene.place].sort((a, b) => a.z - b.z)) {
      const id = story.cast.find((m) => m.id === place.ref)?.assetId;
      if (!id || !this.assets[id] || id in arrivals) continue;
      // Anything the audience has not seen yet sketches itself in.
      arrivals[id] = this.seen.has(id) ? PRESENT : 60 + fresh++ * 220;
      this.seen.add(id);
    }
    for (const id of Object.keys(this.assets)) if (!(id in arrivals)) arrivals[id] = PRESENT;
    return { ...buildTimeline(scene, story, clips, { font: stageFont(lang), arrivals, reduced: this.reduced }), lang };
  }

  private enter(slot: Slot) {
    const id = this.state.slotScene[slot];
    const status = this.state.slots[slot];
    if (!id || status === "waiting" || status === "drawing") {
      // Hold the last frame. The clock keeps running, so everyone keeps breathing.
      this.waitingFor = slot;
      this.patch({ holding: true });
      return;
    }
    this.waitingFor = null;
    this.lateRepairs.forEach((asset, key) => (this.assets = { ...this.assets, [key]: asset }));
    if (this.lateRepairs.size) {
      this.lateRepairs.clear();
      this.patch({ assetTick: this.state.assetTick + 1 });
    }
    let scene = this.state.scenes[id];
    const slots = { ...this.state.slots };
    for (const s of SLOTS) if (slots[s] === "playing") slots[s] = "played";
    slots[slot] = "playing";
    const patch: Partial<AppState> = { slot, slots, holding: false, paused: false, needsTap: false, speaking: null, said: null };

    if (slot === "question") {
      const again = this.state.ask > 0;
      const q = this.story.question;
      if (again) scene = { ...scene, lines: [{ id: q.reaskId, who: q.asker, text: q.reask, emotion: "worried" }] };
      if (this.state.phase === "playing") this.flow("ASK", patch);
      else this.patch(patch);
      this.timeline = { ...this.timelineFor(scene), captions: false, question: { asker: q.asker, tiltFrom: again ? 0 : undefined } };
    } else {
      this.patch(patch);
      const verdict = this.state.answer?.verdict;
      const tone = slot.startsWith("ending") && (verdict === "safe" || verdict === "unsafe") ? verdict : undefined;
      this.timeline = { ...this.timelineFor(scene), tone };
    }
    this.patch({ soundMissing: this.timeline.lines.some((l) => !l.voiced) });
    this.lastLine = null;
    this.advanced = false;
    this.player.play(this.timeline, Object.fromEntries(this.timeline.lines.map((l) => [l.id, this.clips.get(this.clipKey(l.id)) ?? undefined])));
    if (!this.soundLogged) {
      this.soundLogged = true;
      this.mark("first sound");
    }
    setTimeout(() => {
      if (this.player.blocked && !this.state.paused) this.patch({ needsTap: true });
    }, 450);
  }

  /** Called once per frame by the canvas. Returns scene time. */
  frame(): number {
    const t = this.player.now();
    const tl = this.timeline;
    if (tl.prelude) return t;
    const line = lineAt(tl, t);
    const key = line?.id ?? null;
    if (key !== this.lastLine) {
      this.lastLine = key;
      const name = line && line.who !== "narrator" ? (this.story.cast.find((m) => m.id === line.who)?.name ?? null) : null;
      this.patch({
        speaking: line && line.who !== "narrator" ? line.who : null,
        said: line ? { who: name, text: line.text } : this.state.said,
      });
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
      if (this.state.answer?.verdict === "safe") this.timeline = { ...this.timeline, confettiFrom: this.player.now() };
      this.setSlot("ending-2", "played");
      this.flow("FINISH", { speaking: null });
    }
  }

  /* ---------- question ---------- */

  private shuffled(): [OptionId, OptionId] {
    return Math.random() < 0.5 ? ["a", "b"] : ["b", "a"];
  }

  async answer(reply: { option: OptionId } | { audio: Blob }) {
    if (!this.flow("JUDGE", { answer: null })) return;
    const { signal } = this.session;
    const t = this.player.now();
    if (this.timeline.question) this.timeline = { ...this.timeline, question: { ...this.timeline.question, thinkingFrom: t } };
    try {
      const pause = delay(700, signal);
      let result;
      if (this.showcase) {
        if (!("option" in reply)) return;
        const safe = fixtureInfo(this.showcase).safe === reply.option;
        result = { verdict: safe ? ("safe" as const) : ("unsafe" as const), option: reply.option, heardEnglish: null };
      } else {
        const form = new FormData();
        form.set("storyId", this.story.id);
        form.set("language", String(this.state.language));
        form.set("attempt", String(this.state.ask));
        if ("option" in reply) form.set("option", reply.option);
        else form.set("audio", reply.audio, reply.audio.type.includes("mp4") ? "answer.m4a" : "answer.webm");
        const c = this.api("answer", form);
        result = await call(c.path, c.body, AnswerResponse, c.opts);
      }
      await pause;
      if (signal.aborted) return;
      if (result.verdict === "unclear") {
        if (this.state.ask === 0) {
          this.flow("UNCLEAR", { ask: 1, answer: result });
          this.enter("question");
        } else {
          this.stopThinking();
          this.flow("UNCLEAR_AGAIN", { ask: 2, answer: result });
        }
        return;
      }
      this.patch({ answer: result, chosen: result.option });
      await Promise.all([this.loadEndings(result.option, signal), delay(result.heardEnglish ? 1900 : 700, signal)]);
      if (signal.aborted) return;
      this.stopThinking();
      this.flow("RESOLVE");
      this.enter("ending-1");
    } catch (e) {
      if (signal.aborted) return;
      this.stopThinking();
      this.flow("JUDGE_FAILED", { chosen: null, answer: null });
      this.explain(e);
    }
  }

  private stopThinking() {
    const q = this.timeline.question;
    if (q) this.timeline = { ...this.timeline, question: { ...q, thinkingFrom: undefined } };
  }

  private async loadEndings(option: OptionId | null, signal: AbortSignal) {
    // Another answer means other endings, so the old tiles are cleared first.
    const slotScene = { ...this.state.slotScene };
    delete slotScene["ending-1"];
    delete slotScene["ending-2"];
    this.patch({ slotScene, slots: { ...this.state.slots, question: "played", "ending-1": "waiting", "ending-2": "waiting" } });
    if (this.showcase) {
      const kind = this.state.answer?.verdict === "safe" ? "safe" : "unsafe";
      const { scenes } = buildStory(this.showcase, this.state.language ?? undefined);
      const pair = [scenes[`${kind}1`], scenes[`${kind}2`]];
      this.addScenes(pair);
      await this.voice(pair.flatMap((s) => s.lines), signal);
      if (!signal.aborted) this.patch({ slots: { ...this.state.slots, "ending-1": "ready", "ending-2": "ready" } });
      return;
    }
    const opt = option ?? "a";
    await Promise.all((["ending-1", "ending-2"] as const).map((s) => this.loadSlot(s, { part: s, option: opt }, signal)));
  }

  /* ---------- controls ---------- */

  togglePlay() {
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
    const muted = !this.state.muted;
    this.player.setMuted(muted);
    this.patch({ muted });
  }
  get canReplay() {
    return !["briefing", "spine", "drawing", "showcase", "judging", "home"].includes(this.state.phase);
  }
  replayScene() {
    if (this.canReplay && !this.state.holding) this.jump(this.state.slot);
  }
  jump(slot: Slot) {
    const status = this.state.slots[slot];
    if (!this.canReplay || !["ready", "playing", "played"].includes(status)) return;
    const event: FlowEvent = slot === "question" ? "TO_QUESTION" : slot.startsWith("ending") ? "TO_ENDING" : "TO_SCENE";
    if (slot === "question") {
      if (this.state.phase === "playing") {
        this.enter("question");
        return;
      }
      if (!this.flow(event, { ask: this.state.ask === 2 ? 2 : 0, chosen: null, answer: null })) return;
    } else if (!this.flow(event)) return;
    this.enter(slot);
  }
  /** From the first scene, with the same drawings. The question is asked afresh. */
  watchAgain() {
    if (!this.flow("TO_SCENE", { ask: 0, chosen: null, answer: null, optionOrder: this.state.optionOrder })) return;
    this.patch({ slots: { ...this.state.slots, "scene-2": "ready", "scene-3": "ready", question: "ready", "ending-1": "waiting", "ending-2": "waiting" } });
    this.enter("scene-1");
  }

  /* ---------- language ---------- */

  async setLanguage(lang: Lang) {
    const from = this.state.language;
    if (!from || lang === from || this.state.translating || !this.state.story) return;
    if (!this.canReplay) return;
    const { signal } = this.session;
    this.versions.set(from, { story: this.story, scenes: this.state.scenes });
    this.patch({ translating: lang });
    try {
      const wanted = Object.keys(this.state.scenes);
      let next = this.versions.get(lang);
      if (!next || wanted.some((id) => !next?.scenes[id])) {
        if (this.showcase) {
          const b = buildStory(this.showcase, lang);
          next = { story: b.story, scenes: b.scenes };
        } else {
          const c = this.api("translate", { storyId: this.story.id, language: lang, sceneIds: wanted });
          const res = await call(c.path, c.body, TranslateResponse, c.opts);
          const scenes = Object.fromEntries(res.scenes.map((s) => [s.id, s]));
          const bad = [...checkStoryRefs(res.story), ...res.scenes.flatMap((s) => checkSceneRefs(res.story, s))];
          if (bad.length || wanted.some((id) => !scenes[id])) throw new ApiError("bad-response", "translate", bad[0]);
          next = { story: res.story, scenes };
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
      this.versions.set(lang, v);
      const scenes = Object.fromEntries(wanted.map((id) => [id, v.scenes[id]]));
      clearLayoutCache();
      this.patch({
        translating: null,
        language: lang,
        story: v.story,
        scenes,
        brief: this.state.brief ? { ...this.state.brief, title: v.story.title, brief: v.story.brief } : null,
      });
      if (this.state.phase === "judging") return;
      if (this.state.phase === "done") this.flow("TO_ENDING");
      else if (this.state.phase === "answering") this.flow("TO_QUESTION");
      this.enter(this.state.slot);
    } catch {
      if (signal.aborted) return;
      this.patch({ translating: null });
      this.toast(S.toast.translate, "warn");
    }
  }

  /* ---------- showcases: bundled data, no API calls ---------- */

  private showcaseAudio(id: FixtureId, lang: Lang, lineId: string): Promise<ArrayBuffer | null> {
    const url = audioUrl(id, lang, lineId);
    if (!url) return Promise.resolve(null);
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
  async preloadShowcases() {
    const net = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (net?.saveData) return;
    for (const id of FIXTURE_IDS) {
      const { native } = fixtureInfo(id);
      const { story, scenes } = buildStory(id);
      const lines = [...Object.values(scenes).flatMap((s) => s.lines.map((l) => l.id)), story.question.reaskId];
      await Promise.all(lines.map((l) => this.showcaseAudio(id, native, l)));
    }
  }

  async openShowcase(id: FixtureId) {
    if (this.state.phase !== "home") this.reset("home", false);
    void this.player.unlock();
    const { story, scenes } = buildStory(id);
    const order = [...new Set(story.cast.map((m) => m.assetId))];
    this.showcase = id;
    const main = ["s1", "s2", "s3", "q"].map((k) => scenes[k]);
    this.flow("OPEN_SHOWCASE", {
      view: "stage",
      origin: "showcase",
      mode: story.mode,
      story,
      language: story.language,
      brief: { title: story.title, brief: story.brief, sample: false },
      source: story.mode === "drill" ? SAMPLE_PAGE : null,
      assetOrder: order,
      assetStatus: Object.fromEntries(order.map((a) => [a, "ready"])),
      scenes: Object.fromEntries(main.map((s) => [s.id, s])),
      slotScene: Object.fromEntries(main.map((s) => [s.slot, s.id])),
      slots: { ...IDLE_SLOTS, "scene-1": "drawing", "scene-2": "ready", "scene-3": "ready", question: "ready" },
      optionOrder: this.shuffled(),
      error: false,
    });
    this.url("stage");
    this.openEmptyStage();
    this.assets = showcaseAssets(id);
    const { signal } = this.session;
    try {
      await loadStageFont(story.language, story.title);
      if (signal.aborted) return;
      this.showTitle(story.title, story.brief, story.language);
      await this.voice(main.flatMap((s) => this.linesOf(s)), signal);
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
    this.reset("home", false);
    again?.();
  }

  private explain(e: unknown) {
    const kind = e instanceof ApiError ? e.kind : "network";
    if (kind === "aborted") return;
    this.toast(kind === "bad-request" ? S.toast.bad : kind === "network" ? S.toast.network : S.toast.generic, "warn");
  }

  private fail(e: unknown) {
    if (this.session.signal.aborted || (e instanceof ApiError && e.kind === "aborted")) return;
    if (!(e instanceof ApiError)) console.warn("[rangmanch] story stopped:", e);
    if (e instanceof ApiError && e.kind === "quota") {
      const status = this.state.status;
      this.reset("home");
      this.patch({ exhausted: true, status: status ? { ...status, quota: { ...status.quota, left: 0 } } : null });
      return;
    }
    this.explain(e);
    this.session.abort();
    this.session = new AbortController();
    // The stage stays lit behind the message.
    this.patch({ error: true, holding: false });
  }

  private mark(what: string) {
    if (!this.startedAt) return;
    console.info(`[rangmanch] ${what}: ${((performance.now() - this.startedAt) / 1000).toFixed(2)}s`);
  }
}

const preparedShowcases = new Map<FixtureId, AssetMap>();
export function showcaseAssets(id: FixtureId): AssetMap {
  let map = preparedShowcases.get(id);
  if (!map) {
    const { story } = buildStory(id);
    map = Object.fromEntries(story.cast.map((m) => [m.assetId, prepareAsset(FIXTURE_ASSETS[m.assetId])]));
    preparedShowcases.set(id, map);
  }
  return map;
}

export const engine = new StoryEngine();

export function useApp(): AppState {
  return useSyncExternalStore(engine.subscribe, engine.get, () => initialState);
}

