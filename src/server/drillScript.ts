/**
 * What a Safety drill says. The narration is not written by a model: it is the
 * rules from Step 2, word for word and in order, shared across the three scenes.
 * So every rule is spoken once, none can stand in for another, and each line
 * knows which rule it is. The model only stages the pictures and sets the quiz.
 */
import type { Extraction, Lang } from "@/lib/contracts";

export interface DrillLine {
  speakerId: string;
  text: string;
  /** The rule this line reads out. */
  rule?: string;
}

interface DrillSource {
  extraction?: Extraction;
  consequences?: Record<string, string>;
}

/** Scenes that read the rules. */
export const RULE_SCENES = 3;
/** Line id suffixes. Four rules of 400 characters need at most twelve lines in one scene. */
export const LINE_LETTERS = "abcdefghijkl";
/** Short enough that a translation still fits one caption line item (240). */
const PIECE = 180;

export const STOP_LINE: Record<Lang, string> = {
  en: "Stop, check the rule.",
  hi: "रुकिए, नियम देखिए।",
  bn: "থামুন, নিয়মটি দেখুন।",
  ta: "நில்லுங்கள், விதியைப் பாருங்கள்.",
  te: "ఆగండి, నియమాన్ని చూడండి.",
  mr: "थांबा, नियम तपासा.",
  gu: "રોકાઓ, નિયમ તપાસો.",
  kn: "ನಿಲ್ಲಿ, ನಿಯಮವನ್ನು ನೋಡಿ.",
  ml: "നിൽക്കൂ, നിയമം നോക്കൂ.",
  pa: "ਰੁਕੋ, ਨਿਯਮ ਦੇਖੋ।",
  or: "ରହନ୍ତୁ, ନିୟମ ଦେଖନ୍ତୁ।",
};

interface Fixed {
  good: string;
  done: string;
  again: string;
  remember: string;
  /** For a scene with no rule left to read. {n} keeps each one different. */
  part: string;
  quiz: string;
  quizAgain: string;
  follow: string;
  skip: string;
}

const FIXED: Record<Lang, Fixed> = {
  en: { good: "Well done. That follows the rule.", done: "You have been through every rule on this page.", again: "Read it once more on the page, then try again.", remember: "Remember:", part: "Part {n}. Think about the rules you have heard.", quiz: "Look at rule {n}. Should we follow it, or skip it?", quizAgain: "Check rule {n} once more. What should we do?", follow: "Follow the rule", skip: "Skip the rule" },
  hi: { good: "शाबाश। यह नियम के अनुसार है।", done: "आपने इस पन्ने के सभी नियम देख लिए।", again: "पन्ने पर इसे एक बार फिर पढ़िए, फिर कोशिश कीजिए।", remember: "याद रखिए:", part: "भाग {n}। सुने हुए नियमों के बारे में सोचिए।", quiz: "नियम {n} देखिए। हम इसे मानें या छोड़ दें?", quizAgain: "नियम {n} एक बार फिर देखिए। हमें क्या करना चाहिए?", follow: "नियम मानें", skip: "नियम छोड़ दें" },
  bn: { good: "দারুণ। এটি নিয়ম মেনে হয়েছে।", done: "আপনি এই পাতার সব নিয়ম দেখে ফেলেছেন।", again: "পাতায় আরেকবার পড়ুন, তারপর আবার চেষ্টা করুন।", remember: "মনে রাখুন:", part: "পর্ব {n}। যে নিয়মগুলো শুনলেন সেগুলো নিয়ে ভাবুন।", quiz: "নিয়ম {n} দেখুন। আমরা কি এটি মানব, না বাদ দেব?", quizAgain: "নিয়ম {n} আরেকবার দেখুন। আমাদের কী করা উচিত?", follow: "নিয়ম মানুন", skip: "নিয়ম বাদ দিন" },
  ta: { good: "அருமை. இது விதியின்படி உள்ளது.", done: "இந்தப் பக்கத்தின் எல்லா விதிகளையும் பார்த்துவிட்டீர்கள்.", again: "பக்கத்தில் மீண்டும் படித்து, பிறகு முயற்சி செய்யுங்கள்.", remember: "நினைவில் கொள்ளுங்கள்:", part: "பகுதி {n}. கேட்ட விதிகளைப் பற்றி யோசியுங்கள்.", quiz: "விதி {n} பாருங்கள். அதைப் பின்பற்றலாமா, விட்டுவிடலாமா?", quizAgain: "விதி {n} மீண்டும் பாருங்கள். நாம் என்ன செய்ய வேண்டும்?", follow: "விதியைப் பின்பற்று", skip: "விதியை விட்டுவிடு" },
  te: { good: "శభాష్. ఇది నియమం ప్రకారం ఉంది.", done: "మీరు ఈ పేజీలోని అన్ని నియమాలు చూశారు.", again: "పేజీలో మరోసారి చదివి, మళ్ళీ ప్రయత్నించండి.", remember: "గుర్తుంచుకోండి:", part: "భాగం {n}. విన్న నియమాల గురించి ఆలోచించండి.", quiz: "నియమం {n} చూడండి. దాన్ని పాటిద్దామా, వదిలేద్దామా?", quizAgain: "నియమం {n} మరోసారి చూడండి. మనం ఏం చేయాలి?", follow: "నియమం పాటించు", skip: "నియమం వదిలేయి" },
  mr: { good: "शाब्बास. हे नियमाप्रमाणे आहे.", done: "तुम्ही या पानावरील सर्व नियम पाहिले.", again: "पानावर पुन्हा एकदा वाचा, मग पुन्हा प्रयत्न करा.", remember: "लक्षात ठेवा:", part: "भाग {n}. ऐकलेल्या नियमांचा विचार करा.", quiz: "नियम {n} पाहा. तो पाळायचा की सोडायचा?", quizAgain: "नियम {n} पुन्हा पाहा. आपण काय करावे?", follow: "नियम पाळा", skip: "नियम सोडा" },
  gu: { good: "શાબાશ. આ નિયમ પ્રમાણે છે.", done: "તમે આ પાનાના બધા નિયમો જોઈ લીધા.", again: "પાના પર ફરી એક વાર વાંચો, પછી ફરી પ્રયત્ન કરો.", remember: "યાદ રાખો:", part: "ભાગ {n}. સાંભળેલા નિયમો વિશે વિચારો.", quiz: "નિયમ {n} જુઓ. તેને પાળીએ કે છોડી દઈએ?", quizAgain: "નિયમ {n} ફરી જુઓ. આપણે શું કરવું જોઈએ?", follow: "નિયમ પાળો", skip: "નિયમ છોડો" },
  kn: { good: "ಭೇಷ್. ಇದು ನಿಯಮದಂತೆ ಇದೆ.", done: "ನೀವು ಈ ಪುಟದ ಎಲ್ಲಾ ನಿಯಮಗಳನ್ನು ನೋಡಿದ್ದೀರಿ.", again: "ಪುಟದಲ್ಲಿ ಮತ್ತೊಮ್ಮೆ ಓದಿ, ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.", remember: "ನೆನಪಿಡಿ:", part: "ಭಾಗ {n}. ಕೇಳಿದ ನಿಯಮಗಳ ಬಗ್ಗೆ ಯೋಚಿಸಿ.", quiz: "ನಿಯಮ {n} ನೋಡಿ. ಅದನ್ನು ಪಾಲಿಸೋಣವೇ, ಬಿಡೋಣವೇ?", quizAgain: "ನಿಯಮ {n} ಮತ್ತೊಮ್ಮೆ ನೋಡಿ. ನಾವು ಏನು ಮಾಡಬೇಕು?", follow: "ನಿಯಮ ಪಾಲಿಸಿ", skip: "ನಿಯಮ ಬಿಡಿ" },
  ml: { good: "നന്നായി. ഇത് നിയമപ്രകാരമാണ്.", done: "ഈ പേജിലെ എല്ലാ നിയമങ്ങളും നിങ്ങൾ കണ്ടു.", again: "പേജിൽ ഒരിക്കൽ കൂടി വായിച്ച് വീണ്ടും ശ്രമിക്കൂ.", remember: "ഓർക്കുക:", part: "ഭാഗം {n}. കേട്ട നിയമങ്ങളെക്കുറിച്ച് ചിന്തിക്കൂ.", quiz: "നിയമം {n} നോക്കൂ. അത് പാലിക്കണോ, ഒഴിവാക്കണോ?", quizAgain: "നിയമം {n} വീണ്ടും നോക്കൂ. നമ്മൾ എന്തു ചെയ്യണം?", follow: "നിയമം പാലിക്കുക", skip: "നിയമം ഒഴിവാക്കുക" },
  pa: { good: "ਸ਼ਾਬਾਸ਼। ਇਹ ਨਿਯਮ ਅਨੁਸਾਰ ਹੈ।", done: "ਤੁਸੀਂ ਇਸ ਪੰਨੇ ਦੇ ਸਾਰੇ ਨਿਯਮ ਦੇਖ ਲਏ ਹਨ।", again: "ਪੰਨੇ 'ਤੇ ਇੱਕ ਵਾਰ ਫਿਰ ਪੜ੍ਹੋ, ਫਿਰ ਕੋਸ਼ਿਸ਼ ਕਰੋ।", remember: "ਯਾਦ ਰੱਖੋ:", part: "ਭਾਗ {n}। ਸੁਣੇ ਹੋਏ ਨਿਯਮਾਂ ਬਾਰੇ ਸੋਚੋ।", quiz: "ਨਿਯਮ {n} ਦੇਖੋ। ਇਸਨੂੰ ਮੰਨੀਏ ਜਾਂ ਛੱਡ ਦੇਈਏ?", quizAgain: "ਨਿਯਮ {n} ਫਿਰ ਦੇਖੋ। ਸਾਨੂੰ ਕੀ ਕਰਨਾ ਚਾਹੀਦਾ ਹੈ?", follow: "ਨਿਯਮ ਮੰਨੋ", skip: "ਨਿਯਮ ਛੱਡੋ" },
  or: { good: "ସାବାସ। ଏହା ନିୟମ ଅନୁସାରେ ଅଛି।", done: "ଆପଣ ଏହି ପୃଷ୍ଠାର ସବୁ ନିୟମ ଦେଖିସାରିଲେ।", again: "ପୃଷ୍ଠାରେ ଆଉ ଥରେ ପଢ଼ନ୍ତୁ, ତାପରେ ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।", remember: "ମନେରଖନ୍ତୁ:", part: "ଭାଗ {n}। ଶୁଣିଥିବା ନିୟମ ବିଷୟରେ ଭାବନ୍ତୁ।", quiz: "ନିୟମ {n} ଦେଖନ୍ତୁ। ଏହାକୁ ମାନିବା ନା ଛାଡ଼ିବା?", quizAgain: "ନିୟମ {n} ପୁଣି ଦେଖନ୍ତୁ। ଆମେ କ'ଣ କରିବା ଉଚିତ?", follow: "ନିୟମ ମାନନ୍ତୁ", skip: "ନିୟମ ଛାଡ଼ନ୍ତୁ" },
};

const withNumber = (text: string, n: number) => text.replace("{n}", String(n));

/** Splits between words, so a long rule is read in full and nothing is cut off. */
export function inPieces(text: string, size = PIECE): string[] {
  const out: string[] = [];
  let rest = text.trim();
  while (rest.length > size) {
    const cut = rest.lastIndexOf(" ", size);
    const at = cut > size / 2 ? cut : size;
    out.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  return rest ? [...out, rest] : out;
}

const say = (text: string, rule?: string): DrillLine[] => inPieces(text).map((t) => ({ speakerId: "narrator", text: t, rule }));

/** The rules each scene reads: in page order, as evenly as they go, never one twice. */
export function ruleGroups<T>(rules: T[], scenes = RULE_SCENES): T[][] {
  let at = 0;
  return Array.from({ length: scenes }, (_, i) => {
    const size = Math.floor(rules.length / scenes) + (i < rules.length % scenes ? 1 : 0);
    return rules.slice(at, (at += size));
  });
}

/** Scene 0, 1 or 2 of the drill. */
export function ruleLines(source: DrillSource, lang: Lang, scene: number): DrillLine[] {
  const group = ruleGroups(source.extraction?.rules ?? [])[scene];
  return group.length ? group.flatMap((r) => say(r.text, r.id)) : say(withNumber(FIXED[lang].part, scene + 1));
}

/**
 * The two ending scenes. After a wrong answer the page's stated consequence is
 * read, or, when the page gives none, the rule that was asked. Nothing is invented.
 */
export function endingLines(source: DrillSource, lang: Lang, verdict: "safe" | "unsafe", asked: string): DrillLine[][] {
  const words = FIXED[lang];
  if (verdict === "safe") return [say(words.good, asked), say(words.done, asked)];
  const rule = source.extraction?.rules.find((r) => r.id === asked);
  const reminder = source.consequences?.[asked] || rule?.text || "";
  return [[...say(STOP_LINE[lang], asked), ...say(`${words.remember} ${reminder}`, asked)], say(words.again, asked)];
}

/** The question to fall back on when the written one strays from the page. */
export function ruleQuiz(source: DrillSource, lang: Lang, asked: string) {
  const n = Math.max(0, source.extraction?.rules.findIndex((r) => r.id === asked) ?? 0) + 1;
  const words = FIXED[lang];
  return { text: withNumber(words.quiz, n), reask: withNumber(words.quizAgain, n), safeLabel: words.follow, unsafeLabel: words.skip };
}

/** Our own fixed lines are already written in every language, so they are never machine translated. */
export function fixedIn(text: string, from: Lang, to: Lang): string | undefined {
  if (text === STOP_LINE[from]) return STOP_LINE[to];
  for (const key of Object.keys(FIXED[from]) as (keyof Fixed)[]) {
    const [head, tail] = FIXED[from][key].split("{n}");
    if (tail === undefined) {
      if (text === head) return FIXED[to][key];
      continue;
    }
    const n = text.startsWith(head) && text.endsWith(tail) ? text.slice(head.length, text.length - tail.length) : "";
    if (/^\d+$/.test(n)) return withNumber(FIXED[to][key], Number(n));
  }
  return undefined;
}

/** Marks a voice would stumble on. The caption keeps the page's own characters. */
export const speakable = (text: string) =>
  text
    // Brackets holding only symbols, such as "(-.)" or "( )".
    .replace(/\s*[-–]?\s*\([\s\p{P}\p{S}]*\)/gu, "")
    .replace(/\s*(?:→|⇒|⟶|->)\s*/g, ", ")
    .replace(/\s+/g, " ")
    .trim() || text;
