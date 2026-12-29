import type { AspectId, Length } from "../format";
import { NO_JOURNEY, type Coop, type Decision, type Journey, type Sketched } from "./journey";
import type { Answer, Extraction, Lang, Mode, Scene, Slot, Story, Verdict } from "../contracts";

export type Phase =
  | "home"
  | "recording"
  | "typing"
  | "briefing"
  | "spine"
  | "drawing"
  | "playing"
  | "question"
  | "answering"
  | "judging"
  | "ending"
  | "done"
  | "showcase";

export type Origin = "live" | "showcase" | "replay";
export type AssetStatus = "queued" | "drawing" | "checking" | "ready" | "repairing" | "simple";
export type SlotStatus = "waiting" | "drawing" | "ready" | "playing" | "played";
export type DialogId = "how" | "help" | "limits" | "settings" | "privacy" | "recent";

export interface Toast {
  id: number;
  text: string;
  /** Errors stay until dismissed. */
  tone: "info" | "error";
  /** Counts down in the text when set. */
  until?: number;
}

/** One chapter of a longer story, kept so it can be replayed or branched again. */
export interface Chapter {
  /** The choices that led here: "", "s", "su"... */
  code: string;
  story: Story;
  slotScene: Partial<Record<Slot, string>>;
  verdict: Verdict | null;
  /** The road taken from here: a preset ("s"/"u") or a twist letter. */
  step?: string;
}

export interface AppState {
  phase: Phase;
  origin: Origin | null;
  mode: Mode;

  /** Stories left today, or null until the server has answered. */
  remaining: number | null;
  perDay: number;
  /** Which product does each job. Only what is really wired in. */
  products: Record<string, string>;
  /** True while the routes are stand-ins. The interface says so where it matters. */
  sampleServer: boolean;
  exhausted: boolean;
  /** Speech input ran out mid-story: the choice buttons carry on alone. */
  voiceOff: boolean;
  online: boolean;

  /** Project setup, chosen before the stage opens. */
  aspect: AspectId;
  length: Length;
  /** A name the maker typed. Null means the story's own title is used. */
  projectName: string | null;
  /** The chapter on stage, how many there are, and every one reached. Short stories have one. */
  chapter: number;
  totalChapters: number;
  book: Chapter[];
  /** True while the next chapter is being written. */
  writing: boolean;

  /** Two players sharing the mic, or null for solo. */
  coop: Coop | null;
  /** Choices along the road now being played. */
  decisions: Decision[];
  sketched: Sketched[];
  /** Everything explored so far, for the story map. */
  journey: Journey;
  /** A sketch waiting to join the next part of a finished or sample story. */
  doodled: string | null;

  brief: { title: string; brief: string; sample: boolean } | null;
  story: Story | null;
  language: Lang | null;
  scenes: Record<string, Scene>;
  slotScene: Partial<Record<Slot, string>>;
  slots: Record<Slot, SlotStatus>;
  slot: Slot;
  source: Extraction | null;

  assetOrder: string[];
  assetStatus: Record<string, AssetStatus>;
  /** Bumped when a drawing changes, so small canvases redraw. */
  assetTick: number;

  /** Lines the audience has reached, as "sceneId:lineId". The transcript shows only these. */
  heard: Record<string, true>;
  /** The line being spoken, or last spoken, in the scene on stage. */
  activeLine: string | null;
  /** The direction whose ending is loaded. Outlives a return to the question. */
  path: Verdict | null;
  /** The ending now on stage. Kept while the question is re-read, replaced only by a new answer. */
  outcome: { verdict: Verdict; kind: "choice" | "twist" } | null;
  /** Replies at this fork that were not an answer. Empty string: nothing could be heard. */
  misses: string[];
  /** The last check did not come back. Nothing was marked. */
  judgeError: boolean;

  speaking: string | null;
  said: { who: string | null; text: string } | null;
  paused: boolean;
  muted: boolean;
  captions: boolean;
  holding: boolean;
  needsTap: boolean;
  soundMissing: boolean;
  translating: Lang | null;
  curtain: number;

  /** 0 = first ask, 1 = asked again, 2 = buttons only. */
  ask: number;
  /** Shuffled once per story. */
  choiceOrder: [Verdict, Verdict];
  chosen: Verdict | null;
  answer: Answer | null;

  error: boolean;
  composerNote: string | null;
  toasts: Toast[];
  dialog: DialogId | null;
  /** Where someone wanted to go while a story was still being made. */
  leaveTo: string | null;
  /** The card or slide that grows into the stage. */
  launch: string | null;
  /** What was typed into the box, so it is still there if a story does not finish. */
  draft: string | null;
}

export const IDLE_SLOTS: Record<Slot, SlotStatus> = {
  "scene-1": "waiting",
  "scene-2": "waiting",
  "scene-3": "waiting",
  question: "waiting",
  "ending-1": "waiting",
  "ending-2": "waiting",
};

export const initialState: AppState = {
  phase: "home",
  origin: null,
  mode: "open",
  remaining: null,
  perDay: 3,
  products: {},
  sampleServer: false,
  exhausted: false,
  voiceOff: false,
  online: true,
  aspect: "9:16",
  length: "short",
  projectName: null,
  chapter: 0,
  totalChapters: 1,
  book: [],
  writing: false,
  coop: null,
  decisions: [],
  sketched: [],
  journey: NO_JOURNEY,
  doodled: null,
  brief: null,
  story: null,
  language: null,
  scenes: {},
  slotScene: {},
  slots: IDLE_SLOTS,
  slot: "scene-1",
  source: null,
  assetOrder: [],
  assetStatus: {},
  assetTick: 0,
  heard: {},
  activeLine: null,
  path: null,
  outcome: null,
  misses: [],
  judgeError: false,
  speaking: null,
  said: null,
  paused: false,
  muted: false,
  captions: true,
  holding: false,
  needsTap: false,
  soundMissing: false,
  translating: null,
  curtain: 0,
  ask: 0,
  choiceOrder: ["safe", "unsafe"],
  chosen: null,
  answer: null,
  error: false,
  composerNote: null,
  toasts: [],
  dialog: null,
  leaveTo: null,
  launch: null,
  draft: null,
};

/** event -> { from: to }. Anything not listed here cannot happen. */
const FLOW = {
  TAP_MIC: { home: "recording", typing: "recording" },
  MIC_OFF: { recording: "typing" },
  TYPE: { home: "typing" },
  CANCEL: { recording: "home", typing: "home" },
  SEND: { recording: "briefing", typing: "briefing", home: "briefing" },
  SEND_RULES: { home: "spine" },
  BRIEF_OK: { briefing: "spine" },
  SPINE_OK: { spine: "drawing" },
  OPEN_STILL: { home: "showcase" },
  PLAY: { drawing: "playing", showcase: "playing" },
  ASK: { playing: "question" },
  LISTEN: { question: "answering" },
  JUDGE: { answering: "judging" },
  JUDGE_FAILED: { judging: "answering" },
  UNCLEAR: { judging: "question" },
  UNCLEAR_AGAIN: { judging: "answering" },
  RESOLVE: { judging: "ending" },
  FINISH: { ending: "done" },
  /** A midway choice leads on to the next chapter. */
  NEXT_ACT: { judging: "playing" },
  TO_SCENE: { playing: "playing", question: "playing", answering: "playing", ending: "playing", done: "playing" },
  TO_QUESTION: { question: "question", answering: "question", ending: "question", done: "question" },
  TO_ENDING: { ending: "ending", done: "ending" },
  /** From the transcript: back into an ending that has already been watched. */
  REVISIT_ENDING: { playing: "ending", question: "ending", answering: "ending", ending: "ending", done: "ending" },
} satisfies Record<string, Partial<Record<Phase, Phase>>>;

export type FlowEvent = keyof typeof FLOW | "RESET";

export type Action =
  | { type: FlowEvent; patch?: Partial<AppState> }
  | { type: "PATCH"; patch: Partial<AppState> };

export function nextPhase(phase: Phase, event: FlowEvent): Phase | null {
  if (event === "RESET") return "home";
  return (FLOW[event] as Partial<Record<Phase, Phase>>)[phase] ?? null;
}

/** What survives a reset: facts about the visitor, never about a story. */
function keep(s: AppState): Partial<AppState> {
  const { remaining, perDay, products, sampleServer, exhausted, online, muted, captions, toasts, dialog, launch, draft } = s;
  return { remaining, perDay, products, sampleServer, exhausted, online, muted, captions, toasts, dialog, launch, draft };
}

/** The only place the phase changes. Illegal moves return the same state. */
export function reducer(state: AppState, action: Action): AppState {
  if (action.type === "PATCH") {
    const rest = { ...action.patch };
    delete rest.phase; // a patch may never move the phase
    return { ...state, ...rest };
  }
  if (action.type === "RESET") return { ...initialState, ...keep(state), ...action.patch, phase: "home" };
  const phase = nextPhase(state.phase, action.type);
  if (!phase) return state;
  return { ...state, ...action.patch, phase };
}

/** The name shown everywhere: the maker's own, else the story's title. */
export const titleOf = (s: Pick<AppState, "projectName" | "brief">): string | null => s.projectName ?? s.brief?.title ?? null;

/** Which of the five steps the story is on. */
export function stepIndex(phase: Phase): number {
  switch (phase) {
    case "home":
    case "recording":
    case "typing":
    case "briefing":
      return 0;
    case "spine":
    case "drawing":
    case "showcase":
      return 1;
    case "playing":
      return 2;
    case "question":
    case "answering":
    case "judging":
      return 3;
    case "ending":
      return 4;
    case "done":
      return 5;
  }
}

export const isAsking = (p: Phase) => p === "question" || p === "answering" || p === "judging";
export const isLoading = (p: Phase) => p === "briefing" || p === "spine" || p === "drawing" || p === "showcase";
