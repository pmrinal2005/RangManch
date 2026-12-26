import type { IdeaId } from "@/components/home/IdeaArt";
import type { Lang } from "@/lib/contracts";

/** Sentences to start from. These are ideas, not finished stories, and are labelled so. */
export interface Idea {
  id: IdeaId;
  language: Lang;
  text: string;
  english: string;
}

export const IDEAS: Idea[] = [
  { id: "moon", language: "hi", text: "एक चाँद जो समुद्र में नहाने आया", english: "A moon who came to bathe in the sea" },
  { id: "goat", language: "en", text: "A goat who drives the village bus", english: "A goat who drives the village bus" },
  { id: "cat", language: "ta", text: "மீன்களுக்குப் பாட்டுப் பாடும் பூனை", english: "A cat who sings to the fish" },
  { id: "train", language: "bn", text: "পাহাড় দেখে ভয় পাওয়া ছোট্ট রেলগাড়ি", english: "A little train who is scared of a mountain" },
  { id: "mango", language: "en", text: "A mango tree that tells jokes", english: "A mango tree that tells jokes" },
];
