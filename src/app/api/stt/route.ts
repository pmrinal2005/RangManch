/** Words from a short recording (whisper mic, Green Room, Addaa, room turns). Audio is not stored. */
import { assist } from "@/server/assist";
import { formBody, Invalid } from "@/server/route";
import { dictate } from "@/server/sarvam";
import { reserveCredits } from "@/server/store";

export const maxDuration = 30;

export function POST(req: Request) {
  return assist(req, async (r, key) => {
    const audio = (await formBody(r)).get("audio");
    if (!(audio instanceof Blob) || !audio.size || audio.size > 4 * 1024 * 1024) throw new Invalid("audio");
    await reserveCredits(key.own, 0.25);
    const { text } = await dictate(key, audio);
    return Response.json({ text: text.slice(0, 400) });
  });
}
