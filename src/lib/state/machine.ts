import type { Answer, Extraction, Lang, Mode, Scene, Slot, Status, Story } from "../contracts";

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

export type View = "home" | "drill" | "showcases" | "stage";
export type AssetStatus = "queued" | "drawing" | "checking" | "ready" | "repairing" | "simple";
export type SlotStatus = "waiting" | "drawing" | "ready" | "playing" | "played";
export type OptionId = "a" | "b";

export interface Toast {
  id: number;
  text: string;
  tone: "info" | "warn";
  /** Counts down in the text when set. */
  until?: number;
}

export interface AppState {
  phase: Phase;
  view: View;
  origin: "live" | "showcase" | null;
  mode: Mode;
  status: Status | null;
  exhausted: boolean;
  online: boolean;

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

  speaking: string | null;
  said: { who: string | null; text: string } | null;
  paused: boolean;
  muted: boolean;
  holding: boolean;
  needsTap: boolean;
  soundMissing: boolean;
  translating: Lang | null;
  curtain: number;

  /** 0 = first ask, 1 = asked again, 2 = buttons only. */
  ask: number;
  optionOrder: [OptionId, OptionId];
  chosen: OptionId | null;
  answer: Answer | null;

  error: boolean;
  composerNote: string | null;
  toasts: Toast[];
  howOpen: boolean;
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
  view: "home",
  origin: null,
  mode: "open",
  status: null,
  exhausted: false,
  online: true,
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
  speaking: null,
  said: null,
  paused: false,
  muted: false,
  holding: false,
  needsTap: false,
  soundMissing: false,
  translating: null,
  curtain: 0,
  ask: 0,
  optionOrder: ["a", "b"],
  chosen: null,
  answer: null,
  error: false,
  composerNote: null,
  toasts: [],
  howOpen: false,
};

/** event -> { from: to }. Anything not listed here cannot happen. */
const FLOW = {
  TAP_MIC: { home: "recording", typing: "recording" },
  MIC_OFF: { recording: "typing" },
  TYPE: { home: "typing" },
  CANCEL: { recording: "home", typing: "home" },
  SEND: { recording: "briefing", typing: "briefing", home: "briefing" },
  SEND_RULES: { home: "spine" },
  TURNED_DOWN: { briefing: "home", spine: "home" },
  BRIEF_OK: { briefing: "spine" },
  SPINE_OK: { spine: "drawing" },
  OPEN_SHOWCASE: { home: "showcase", typing: "showcase" },
  PLAY: { drawing: "playing", showcase: "playing" },
  ASK: { playing: "question" },
  LISTEN: { question: "answering" },
  JUDGE: { answering: "judging" },
  JUDGE_FAILED: { judging: "answering" },
  UNCLEAR: { judging: "question" },
  UNCLEAR_AGAIN: { judging: "answering" },
  RESOLVE: { judging: "ending" },
  FINISH: { ending: "done" },
  TO_SCENE: { playing: "playing", question: "playing", answering: "playing", ending: "playing", done: "playing" },
  TO_QUESTION: { question: "question", answering: "question", ending: "question", done: "question" },
  TO_ENDING: { ending: "ending", done: "ending" },
} satisfies Record<string, Partial<Record<Phase, Phase>>>;

export type FlowEvent = keyof typeof FLOW | "RESET";

export type Action =
  | { type: FlowEvent; patch?: Partial<AppState> }
  | { type: "PATCH"; patch: Partial<AppState> };

export function nextPhase(phase: Phase, event: FlowEvent): Phase | null {
  if (event === "RESET") return "home";
  return (FLOW[event] as Partial<Record<Phase, Phase>>)[phase] ?? null;
}

/** The only place the phase changes. Illegal moves return the same state. */
export function reducer(state: AppState, action: Action): AppState {
  if (action.type === "PATCH") {
    const rest = { ...action.patch };
    delete rest.phase; // a patch may never move the phase
    return { ...state, ...rest };
  }
  if (action.type === "RESET") {
    const { status, exhausted, online, muted, toasts } = state;
    return { ...initialState, status, exhausted, online, muted, toasts, ...action.patch, phase: "home" };
  }
  const phase = nextPhase(state.phase, action.type);
  if (!phase) return state;
  return { ...state, ...action.patch, phase };
}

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
