import type { Lang } from "@/lib/contracts";

/** Section ids. They stay clear of the studio's own #how, #showcases and #drill (see entry.ts). */
export const NAV: [id: string, label: string][] = [
  ["story", "The story"],
  ["languages", "Languages"],
  ["page-drill", "Safety drill"],
  ["gallery", "Showcases"],
  ["questions", "Questions"],
];

export const LANGS: Lang[] = ["hi", "ta", "bn", "te", "mr", "gu", "kn", "ml", "pa", "or", "en"];

/** Who does what behind the curtain, in the order a story needs them. */
export const CREW: { job: string; model: string; note: string }[] = [
  { job: "Cleans up what you said", model: "Dictate", note: "Your spoken idea comes back as one short brief." },
  { job: "Plans the story and writes the lines", model: "Sarvam 105B Conversations", note: "The plan is frozen, so later scenes cannot add new characters." },
  { job: "Looks at each hero with fresh eyes", model: "Clef", note: "A blind test: can it tell what was drawn?" },
  { job: "Gives everyone a voice", model: "Bulbul v4 Flash", note: "Every line is spoken in the language of the story." },
  { job: "Listens to your answer", model: "Saaras v4", note: "Speak in your own language. It understands." },
  { job: "Decides which ending you chose", model: "Sarvam Prism", note: "It handles “don’t” and “not yet”, and asks once more if unsure." },
  { job: "Carries the story into another language", model: "Sarvam Translate", note: "Switch after the story has played." },
  { job: "Reads the rules off your page", model: "Document AI Extract", note: "Each rule keeps its place on the page." },
];

export const MOMENTS: { who: string; where: string; text: string }[] = [
  { who: "Parent", where: "at home", text: "At bedtime, a child asks for a peacock who repairs scooters. A parent says it once, and the two of them watch it happen." },
  { who: "Teacher", where: "in school", text: "A lesson becomes a short scene, then the class argues about which answer to give the character." },
  { who: "Trainer", where: "on the floor", text: "One page of spill rules goes in. The team practises the choice before anyone has to make it for real." },
  { who: "Health worker", where: "in the field", text: "A hygiene story plays in the listener’s own language, and the answer shows what was understood." },
  { who: "Frontline worker", where: "on shift", text: "The source box opens on the exact line of the page a scene came from." },
  { who: "Children", where: "at play", text: "They start a story, choose one ending, then replay it to see the other road." },
];

export const FAQS: { q: string; a: string }[] = [
  {
    q: "What is Rangmanch?",
    a: "A small theatre for your ideas. Speak any story, watch it get drawn, voiced and animated, then answer a character’s question to change the ending. It is not a chatbot and not a video generator.",
  },
  {
    q: "What can it draw well, and what not?",
    a: "Say any scene and you get a drawn version. Likenesses of real people, complex interactions and abstract ideas will look rough.",
  },
  {
    q: "Which languages can I use?",
    a: "Hindi, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Odia and English. There is no language menu to set before you speak an idea, and you can switch languages afterwards.",
  },
  {
    q: "Do I need an account or a key?",
    a: "No account. The four showcase stories play without any key. New live stories have daily limits and need Sarvam credit, either from this site or from your own key, which stays in your browser.",
  },
  {
    q: "What happens to my voice and my page?",
    a: "Mic audio and the uploaded page file are not stored. If the site runs with a database, it keeps story sessions, including your idea text and the rules taken from a page, plus drawings, translations and generated voices. These do not yet expire automatically.",
  },
  {
    q: "Is a safety drill a certificate?",
    a: "No. It is a comprehension aid, not certification. Each scene links back to the page so you can check it against the source.",
  },
];
