/** One finished story along the chosen path. Every export format is written from this. */
import type { Clip } from "../audio/player";
import type { Lang, Mode, Scene, Slot, Story, Verdict } from "../contracts";
import { FRAMES, type AspectId } from "../format";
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
  aspect: AspectId;
  verdict: Verdict;
  title: string;
  brief: string;
  /** Longer stories add which chapter a part is in, and that chapter's question and choice. */
  parts: { slot: Slot; scene: Scene; chapter?: number; question?: Story["question"]; verdict?: Verdict; label?: string }[];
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
  /** Unique within the story, for file names. */
  key: string;
  chapter?: number;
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
  chapter: string;
}

const h = (scene: string, question: string, choice: string, ending: string, cast: string, language: string, narrator: string): Omit<Headings, "chapter"> => ({ scene, question, choice, ending, cast, language, narrator });

const CHAPTER: Record<Lang, string> = { en: "Chapter", hi: "अध्याय", bn: "অধ্যায়", ta: "அத்தியாயம்", te: "అధ్యాయం", mr: "प्रकरण", gu: "પ્રકરણ", kn: "ಅಧ್ಯಾಯ", ml: "അധ്യായം", pa: "ਅਧਿਆਇ", or: "ଅଧ୍ୟାୟ" };

/** The few words an export adds around the story, in the story's language. */
const HEADINGS: Record<Lang, Omit<Headings, "chapter">> = {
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
  aspect: AspectId;
  verdict: Verdict;
  choice: string;
  /** One entry per question answered. */
  choices: { verdict: Verdict; label: string }[];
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
  const headings: Headings = { ...HEADINGS[language], chapter: CHAPTER[language] };
  const font = stageFont(language);
  const frame = FRAMES[snap.aspect];
  const name = (who: string) => (who === "narrator" ? null : (story.entities.find((m) => m.id === who)?.nameLocal ?? null));
  const labelOf = (q: Story["question"], v: Verdict) => (v === "safe" ? q.safeLabel : q.unsafeLabel);
  const arrivals = Object.fromEntries(Object.keys(snap.assets).map((id) => [id, PRESENT]));

  let at = 0;
  let silentLines = 0;
  const parts: Part[] = [];
  const choices: ExportDoc["choices"] = [];
  const keyOf = (id: PartId, chapter?: number) => (chapter === undefined ? id : `${chapter + 1}-${id}`);
  const add = (id: PartId, scene: Scene, verdict: Verdict, chapter?: number) => {
    const built = buildTimeline(scene, story, snap.clips, { font, arrivals, reduced: false, captions: true });
    const timeline: Timeline = { ...built, lang: language, captionSize: CAPTION_SIZE, frame };
    if (id === "question") timeline.question = { asker: scene.focus ?? story.question.asker };
    if (id === "question") timeline.captions = false;
    if (id === "ending-1" || id === "ending-2") timeline.tone = verdict;
    const cues = timeline.lines.map((l) => {
      const clip = snap.clips[l.id];
      if (!clip) silentLines++;
      return { lineId: l.id, speaker: name(l.who), text: l.text, startMs: at + l.startMs, endMs: at + l.endMs, clip };
    });
    parts.push({ id, key: keyOf(id, chapter), chapter, scene, cues, startMs: at, durationMs: timeline.durationMs, timeline });
    at += timeline.durationMs;
  };

  for (const { slot, scene, chapter, question, verdict = snap.verdict, label: own } of snap.parts) {
    if (slot !== "question") {
      add(slot, scene, verdict, chapter);
      continue;
    }
    // The question as the bubble showed it, then the direction that was chosen.
    const q = question ?? story.question;
    const label = own ?? labelOf(q, verdict);
    choices.push({ verdict, label });
    add("question", { ...scene, lines: scene.lines.slice(0, 1).map((l) => ({ ...l, text: q.text })) }, verdict, chapter);
    parts.push({
      id: "choice",
      key: keyOf("choice", chapter),
      chapter,
      scene,
      cues: [{ lineId: "choice", speaker: null, text: label, startMs: at, endMs: at + CHOICE_MS }],
      startMs: at,
      durationMs: CHOICE_MS,
      timeline: { ...parts[parts.length - 1].timeline, lines: [], durationMs: CHOICE_MS },
    });
    at += CHOICE_MS;
  }

  const sections = [...new Set(parts.map((p) => p.chapter))].flatMap((chapter) => {
    const of = (...ids: PartId[]) => parts.filter((p) => p.chapter === chapter && ids.includes(p.id));
    const head = (text: string) => (chapter === undefined ? text : `${headings.chapter} ${chapter + 1} · ${text}`);
    const all: Section[] = [
      { id: "scene-1", heading: head(`${headings.scene} 1`), parts: of("scene-1") },
      { id: "scene-2", heading: head(`${headings.scene} 2`), parts: of("scene-2") },
      { id: "scene-3", heading: head(`${headings.scene} 3`), parts: of("scene-3") },
      { id: "question", heading: head(headings.question), parts: of("question") },
      { id: "choice", heading: head(headings.choice), parts: of("choice") },
      { id: "ending", heading: headings.ending, parts: of("ending-1", "ending-2") },
    ];
    return all.filter((s) => s.parts.length);
  });
  return {
    title: snap.title,
    brief: snap.brief,
    language,
    languageName: LANGUAGE_NAMES[language].native,
    mode: snap.mode,
    aspect: snap.aspect,
    verdict: snap.verdict,
    choice: choices[choices.length - 1]?.label ?? "",
    choices,
    cast: [...new Set(story.entities.map((e) => e.nameLocal))],
    sections,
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
