/** One finished story along the chosen path. Every export format is written from this. */
import type { Clip } from "../audio/player";
import type { Lang, Mode, Scene, Slot, Story, Verdict } from "../contracts";
import { stageFont } from "../fonts";
import { CAPTION_SIZE } from "../render/draw";
import { splitGraphemes } from "../render/layout";
import type { AssetMap } from "../render/sketch";
import { buildTimeline, PRESENT, type Timeline } from "../state/timeline";
import { LANGUAGE_NAMES, S } from "../strings";

export interface ExportSnapshot {
  story: Story;
  language: Lang;
  mode: Mode;
  verdict: Verdict;
  title: string;
  brief: string;
  parts: { slot: Slot; scene: Scene }[];
  /** Voices by line id, in the exported language. */
  clips: Record<string, Clip>;
  assets: AssetMap;
}

export interface Cue {
  lineId: string;
  speaker: string | null;
  text: string;
  /** From the start of the whole story. */
  startMs: number;
  endMs: number;
  clip?: Clip;
}

export type PartId = Slot | "choice";

export interface Part {
  id: PartId;
  scene: Scene;
  cues: Cue[];
  startMs: number;
  durationMs: number;
  /** For drawing this part. Times are local to the part. */
  timeline: Timeline;
}

export type SectionId = "scene-1" | "scene-2" | "scene-3" | "question" | "choice" | "ending";

export interface Section {
  id: SectionId;
  heading: string;
  parts: Part[];
}

export interface Headings {
  scene: string;
  question: string;
  choice: string;
  ending: string;
  cast: string;
  language: string;
  narrator: string;
}

const h = (scene: string, question: string, choice: string, ending: string, cast: string, language: string, narrator: string): Headings => ({ scene, question, choice, ending, cast, language, narrator });

/** The few words an export adds around the story, in the story's language. */
const HEADINGS: Record<Lang, Headings> = {
  en: h("Scene", "Question", "Your choice", "Ending", "Cast", "Language", "Narrator"),
  hi: h("दृश्य", "सवाल", "आपका चुनाव", "अंत", "पात्र", "भाषा", "सूत्रधार"),
  bn: h("দৃশ্য", "প্রশ্ন", "আপনার পছন্দ", "সমাপ্তি", "চরিত্র", "ভাষা", "কথক"),
  ta: h("காட்சி", "கேள்வி", "உங்கள் தேர்வு", "முடிவு", "கதாபாத்திரங்கள்", "மொழி", "கதைசொல்லி"),
  te: h("దృశ్యం", "ప్రశ్న", "మీ ఎంపిక", "ముగింపు", "పాత్రలు", "భాష", "కథకుడు"),
  mr: h("दृश्य", "प्रश्न", "तुमची निवड", "शेवट", "पात्रे", "भाषा", "निवेदक"),
  gu: h("દૃશ્ય", "પ્રશ્ન", "તમારી પસંદગી", "અંત", "પાત્રો", "ભાષા", "કથાકાર"),
  kn: h("ದೃಶ್ಯ", "ಪ್ರಶ್ನೆ", "ನಿಮ್ಮ ಆಯ್ಕೆ", "ಅಂತ್ಯ", "ಪಾತ್ರಗಳು", "ಭಾಷೆ", "ನಿರೂಪಕ"),
  ml: h("രംഗം", "ചോദ്യം", "നിങ്ങളുടെ തിരഞ്ഞെടുപ്പ്", "അവസാനം", "കഥാപാത്രങ്ങൾ", "ഭാഷ", "ആഖ്യാതാവ്"),
  pa: h("ਦ੍ਰਿਸ਼", "ਸਵਾਲ", "ਤੁਹਾਡੀ ਚੋਣ", "ਅੰਤ", "ਪਾਤਰ", "ਭਾਸ਼ਾ", "ਸੂਤਰਧਾਰ"),
  or: h("ଦୃଶ୍ୟ", "ପ୍ରଶ୍ନ", "ଆପଣଙ୍କ ପସନ୍ଦ", "ସମାପ୍ତି", "ଚରିତ୍ର", "ଭାଷା", "କଥାକାର"),
};

export interface ExportDoc {
  title: string;
  brief: string;
  language: Lang;
  languageName: string;
  mode: Mode;
  verdict: Verdict;
  choice: string;
  cast: string[];
  sections: Section[];
  parts: Part[];
  totalMs: number;
  headings: Headings;
  /** Safety drills keep their label wherever they go. */
  notice: string | null;
  story: Story;
  assets: AssetMap;
  /** Lines with no recorded voice. */
  silentLines: number;
}

const CHOICE_MS = 2600;

export function buildDoc(snap: ExportSnapshot): ExportDoc {
  const { story, language } = snap;
  const headings = HEADINGS[language];
  const font = stageFont(language);
  const q = story.question;
  const name = (who: string) => (who === "narrator" ? null : (story.entities.find((m) => m.id === who)?.nameLocal ?? null));
  const choice = snap.verdict === "safe" ? q.safeLabel : q.unsafeLabel;
  const arrivals = Object.fromEntries(Object.keys(snap.assets).map((id) => [id, PRESENT]));

  let at = 0;
  let silentLines = 0;
  const parts: Part[] = [];
  const add = (id: PartId, scene: Scene) => {
    const built = buildTimeline(scene, story, snap.clips, { font, arrivals, reduced: false, captions: true });
    const timeline: Timeline = { ...built, lang: language, captionSize: CAPTION_SIZE };
    if (id === "question") timeline.question = { asker: q.asker };
    if (id === "ending-1" || id === "ending-2") timeline.tone = snap.verdict;
    const cues = timeline.lines.map((l) => {
      const clip = snap.clips[l.id];
      if (!clip) silentLines++;
      return { lineId: l.id, speaker: name(l.who), text: l.text, startMs: at + l.startMs, endMs: at + l.endMs, clip };
    });
    parts.push({ id, scene, cues, startMs: at, durationMs: timeline.durationMs, timeline });
    at += timeline.durationMs;
  };

  for (const { slot, scene } of snap.parts) {
    if (slot !== "question") {
      add(slot, scene);
      continue;
    }
    // The question as the bubble showed it, then the direction that was chosen.
    add("question", { ...scene, lines: scene.lines.slice(0, 1).map((l) => ({ ...l, text: q.text })) });
    parts.push({
      id: "choice",
      scene,
      cues: [{ lineId: "choice", speaker: null, text: choice, startMs: at, endMs: at + CHOICE_MS }],
      startMs: at,
      durationMs: CHOICE_MS,
      timeline: { ...parts[parts.length - 1].timeline, lines: [], durationMs: CHOICE_MS },
    });
    at += CHOICE_MS;
  }

  const of = (...ids: PartId[]) => parts.filter((p) => ids.includes(p.id));
  return {
    title: snap.title,
    brief: snap.brief,
    language,
    languageName: LANGUAGE_NAMES[language].native,
    mode: snap.mode,
    verdict: snap.verdict,
    choice,
    cast: [...new Set(story.entities.map((e) => e.nameLocal))],
    sections: [
      { id: "scene-1", heading: `${headings.scene} 1`, parts: of("scene-1") },
      { id: "scene-2", heading: `${headings.scene} 2`, parts: of("scene-2") },
      { id: "scene-3", heading: `${headings.scene} 3`, parts: of("scene-3") },
      { id: "question", heading: headings.question, parts: of("question") },
      { id: "choice", heading: headings.choice, parts: of("choice") },
      { id: "ending", heading: headings.ending, parts: of("ending-1", "ending-2") },
    ],
    parts,
    totalMs: at,
    headings,
    notice: snap.mode === "drill" ? S.drill.label : null,
    story: { ...story, language },
    assets: snap.assets,
    silentLines,
  };
}

/** "पतंग-और-कौआ_Hindi.pdf": letters and their vowel marks in any script survive. */
export function fileName(doc: Pick<ExportDoc, "title" | "language">, ext: string): string {
  const slug = doc.title
    .normalize("NFC")
    .replace(/[^\p{L}\p{M}\p{N}\u200c\u200d]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  const short = splitGraphemes(slug).slice(0, 48).join("").replace(/-+$/, "");
  return `${short || "rangmanch-story"}_${LANGUAGE_NAMES[doc.language].english}.${ext}`;
}
