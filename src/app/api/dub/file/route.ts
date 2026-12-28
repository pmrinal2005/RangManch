/** Streams a finished dub (or its subtitles) through this origin, so it can be previewed, saved and shared. */
import { LangSchema } from "@/lib/contracts";
import { dubCode, JobRef } from "@/server/dubbing";
import { sfetch } from "@/server/sarvam";
import { owns, reply, withKey } from "@/server/studio";

export const maxDuration = 60;
const Body = JobRef.extend({ target: LangSchema });

export function POST(req: Request) {
  return withKey(req, async (key) => {
    const raw = (await req.json().catch(() => null)) as { type?: string } | null;
    const body = Body.safeParse(raw);
    const type = raw?.type === "srt" ? "srt" : "video";
    if (!body.success) return reply(422, { error: "rejected" });
    const { jobId, token, target } = body.data;
    if (!owns(key, `dub:${jobId}`, token)) return reply(403, { error: "not-yours" });
    const res = (await sfetch(key, `/dubbing/jobs/${encodeURIComponent(jobId)}/export-status?limit=50`, { method: "GET", timeoutMs: 15_000 })) as {
      data?: { exports?: { target_language?: string; export_type?: string; status?: string; download_url?: string }[] };
    };
    // The address comes from Sarvam's answer, never from the request.
    const url = res.data?.exports?.find((x) => x.target_language === dubCode(target) && x.export_type === type && x.status === "completed")?.download_url;
    if (!url) return reply(404, { error: "gone" });
    const file = await fetch(url);
    if (!file.ok || !file.body) return reply(503, { error: "unavailable" });
    return new Response(file.body, { headers: { "content-type": type === "srt" ? "text/plain; charset=utf-8" : "video/mp4", "cache-control": "private, no-store" } });
  });
}
