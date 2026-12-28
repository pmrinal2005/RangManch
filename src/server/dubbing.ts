/** Content Studio dubbing: the fixed facts, shared by the three /api/dub routes. */
import { z } from "zod";
import { MAX_DUB_SECONDS } from "@/lib/export/dubLimits";

export const JobRef = z.object({ jobId: z.string().regex(/^[\w-]{4,80}$/), token: z.string().max(80).optional() });
/** Dubbing spells Odia or-IN, unlike speech (od-IN). */
export const dubCode = (lang: string) => `${lang}-IN`;
/** Generous ceiling for the recorder's bitrate, used to stop a short job carrying a long film. */
export const maxBytes = (seconds: number) => Math.ceil(Math.min(seconds, MAX_DUB_SECONDS) + 5) * 450_000;
