/**
 * Shared plumbing for the small "companion" routes (whisper, drill intros,
 * backstage, addaa, say, stt, room beats). They all need a Sarvam key: the
 * server's, or the visitor's own in x-sarvam-key. Nothing is logged or stored.
 */
import { z } from "zod";
import { route } from "./route";
import { chatJson, STORY_MODEL, type Key } from "./sarvam";
import { reserveCredits } from "./store";

const needKey = async () => Response.json({ needKey: true }, { status: 403 });

/** Like route(), but with no sample stand-in: without a key the caller is asked for one. */
export const assist = (req: Request, live: (req: Request, key: Key) => Promise<Response>) => route(req, needKey, live);

/** One small JSON answer from the story model, validated, with a single retry. */
export async function ask<T>(
  key: Key,
  name: string,
  schema: z.ZodType<T>,
  system: string,
  user: string,
  opts: { maxTokens?: number; temperature?: number; check?: (v: T) => string | null } = {},
): Promise<T> {
  let problem = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    await reserveCredits(key.own, 0.06);
    try {
      const raw = await chatJson(key, {
        model: STORY_MODEL,
        name,
        system,
        user: attempt ? `${user}\n\nYour last answer was rejected: ${problem}. Answer again, shorter.` : user,
        schema: z.toJSONSchema(schema) as Record<string, unknown>,
        format: "object",
        maxTokens: opts.maxTokens ?? 700,
        temperature: opts.temperature ?? 0.6,
      });
      const value = schema.parse(raw);
      const issue = opts.check?.(value);
      if (issue) throw new Error(issue);
      return value;
    } catch (e) {
      if (e && typeof e === "object" && ("status" in e || (e as Error).constructor.name === "QuotaExhausted")) throw e;
      problem = (e instanceof Error ? e.message : String(e)).slice(0, 200);
    }
  }
  throw new Error(`${name}: ${problem}`);
}

export const SAFE_STYLE = "Keep everything family friendly: no violence, slurs, sexual content, medical or financial advice. If an input is unsafe or nonsense, gently turn it into something harmless instead of repeating it.";
