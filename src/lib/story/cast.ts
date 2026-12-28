/** How each speaker looks in captions: a name and a steady colour. */
import type { Story } from "../contracts";

/** Dark enough to carry white text. */
export const CAST_COLORS = ["#c2560f", "#1f7a7c", "#a8325f", "#4b55b8", "#3d7a3f", "#8a5a12", "#7a3fa0", "#b23a2c"];
export const NARRATOR_COLOR = "#4a3d55";

export const NARRATOR_NAME: Record<string, string> = {
  en: "Narrator",
  hi: "सूत्रधार",
  bn: "কথক",
  ta: "கதைசொல்லி",
  te: "కథకుడు",
  mr: "निवेदक",
  gu: "કથાકાર",
  kn: "ನಿರೂಪಕ",
  ml: "ആഖ്യാതാവ്",
  pa: "ਸੂਤਰਧਾਰ",
  or: "କଥାକାର",
};

export function speakerOf(story: Story, who: string): { name: string; color: string; narrator: boolean } {
  const index = story.entities.findIndex((e) => e.id === who);
  if (index < 0) return { name: NARRATOR_NAME[story.language] ?? NARRATOR_NAME.en, color: NARRATOR_COLOR, narrator: true };
  return { name: story.entities[index].nameLocal, color: CAST_COLORS[index % CAST_COLORS.length], narrator: false };
}
