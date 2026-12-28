/**
 * The emotional beat of a scene and the camera move that suits it. Both are
 * derived from the scene itself, so showcases and stories saved earlier get
 * them too; a mood chosen by the writer wins when there is one.
 */
import type { Lang, Mode, Scene, Slot, Verdict } from "../contracts";

export const MOODS = ["warm", "curious", "tense", "rainy", "market", "calm", "alert"] as const;
export type Mood = (typeof MOODS)[number];

export const CAMERAS = ["drift", "push", "pull", "shake", "hold"] as const;
export type CameraMove = (typeof CAMERAS)[number];

export const MOOD_LABEL: Record<Mood, string> = {
  warm: "warm and cheerful",
  curious: "curious",
  tense: "tense",
  rainy: "rainy",
  market: "bustling",
  calm: "calm",
  alert: "urgent safety alert",
};

/** The same names in the story's own language. */
const LOCAL: Record<Exclude<Lang, "en">, Record<Mood, string>> = {
  hi: { warm: "गर्मजोशी और खुशी", curious: "जिज्ञासा", tense: "तनाव", rainy: "बरसाती", market: "चहल-पहल", calm: "शांति", alert: "सुरक्षा की गंभीर चेतावनी" },
  bn: { warm: "উষ্ণ ও আনন্দময়", curious: "কৌতূহল", tense: "উত্তেজনা", rainy: "বৃষ্টিভেজা", market: "জমজমাট", calm: "শান্ত", alert: "জরুরি সুরক্ষা সতর্কতা" },
  ta: { warm: "இதமும் மகிழ்ச்சியும்", curious: "ஆர்வம்", tense: "பதற்றம்", rainy: "மழைக்காலம்", market: "பரபரப்பு", calm: "அமைதி", alert: "அவசர பாதுகாப்பு எச்சரிக்கை" },
  te: { warm: "ఆప్యాయత, ఉల్లాసం", curious: "ఆసక్తి", tense: "ఉత్కంఠ", rainy: "వర్షపు వాతావరణం", market: "సందడి", calm: "ప్రశాంతత", alert: "అత్యవసర భద్రతా హెచ్చరిక" },
  mr: { warm: "उबदार आणि आनंदी", curious: "कुतूहल", tense: "तणाव", rainy: "पावसाळी", market: "गजबज", calm: "शांतता", alert: "तातडीचा सुरक्षा इशारा" },
  gu: { warm: "હૂંફ અને ખુશી", curious: "જિજ્ઞાસા", tense: "તણાવ", rainy: "વરસાદી", market: "ધમધમાટ", calm: "શાંતિ", alert: "તાત્કાલિક સલામતી ચેતવણી" },
  kn: { warm: "ಆತ್ಮೀಯ ಮತ್ತು ಉಲ್ಲಾಸ", curious: "ಕುತೂಹಲ", tense: "ಆತಂಕ", rainy: "ಮಳೆಗಾಲ", market: "ಗಿಜಿಗುಡುವಿಕೆ", calm: "ಶಾಂತ", alert: "ತುರ್ತು ಸುರಕ್ಷತಾ ಎಚ್ಚರಿಕೆ" },
  ml: { warm: "ഊഷ്മളവും സന്തോഷവും", curious: "ജിജ്ഞാസ", tense: "പിരിമുറുക്കം", rainy: "മഴക്കാലം", market: "തിരക്കും ബഹളവും", calm: "ശാന്തം", alert: "അടിയന്തര സുരക്ഷാ മുന്നറിയിപ്പ്" },
  pa: { warm: "ਨਿੱਘ ਅਤੇ ਖੁਸ਼ੀ", curious: "ਜਗਿਆਸਾ", tense: "ਤਣਾਅ", rainy: "ਮੀਂਹ ਵਾਲਾ", market: "ਚਹਿਲ-ਪਹਿਲ", calm: "ਸ਼ਾਂਤੀ", alert: "ਜ਼ਰੂਰੀ ਸੁਰੱਖਿਆ ਚੇਤਾਵਨੀ" },
  or: { warm: "ଉଷ୍ମତା ଓ ଖୁସି", curious: "କୌତୂହଳ", tense: "ଉତ୍କଣ୍ଠା", rainy: "ବର୍ଷାଭିଜା", market: "ଚହଳପହଳ", calm: "ଶାନ୍ତ", alert: "ଜରୁରୀ ସୁରକ୍ଷା ସତର୍କତା" },
};

export const moodLabel = (mood: Mood, lang: Lang) => (lang === "en" ? MOOD_LABEL : LOCAL[lang])[mood];

const has = (scene: Scene, emotion: "worried" | "surprised" | "happy") => scene.lines.some((l) => l.emotion === emotion) || scene.place.some((p) => p.emotion === emotion);

export function moodOf(scene: Scene, mode: Mode, slot: Slot, verdict?: Verdict): Mood {
  const ending = slot.startsWith("ending");
  if (ending && verdict === "safe") return slot === "ending-2" ? "calm" : "warm";
  if (ending && verdict === "unsafe") return mode === "drill" ? (slot === "ending-1" ? "alert" : "tense") : slot === "ending-1" ? "tense" : "calm";
  if (slot === "question") return mode === "drill" ? "tense" : "curious";
  if (scene.mood && (MOODS as readonly string[]).includes(scene.mood)) return scene.mood as Mood;
  if (scene.backdrop === "rain") return "rainy";
  if (has(scene, "worried")) return "tense";
  if (has(scene, "surprised")) return "curious";
  if (scene.backdrop === "bazaar" || scene.backdrop === "fair") return "market";
  return "warm";
}

export function cameraFor(scene: Scene, mode: Mode, slot: Slot, mood: Mood): CameraMove {
  if (slot === "question") return "push";
  if (mood === "alert") return "shake";
  if (slot === "ending-2") return "pull";
  if (has(scene, "surprised")) return "shake";
  if (slot === "scene-1") return "drift";
  if (scene.focus && (has(scene, "worried") || mood === "curious" || slot === "scene-3")) return "push";
  if (scene.place.some((p) => p.travel || p.enter !== "none")) return "drift";
  return mode === "drill" ? "hold" : scene.focus ? "push" : "drift";
}
