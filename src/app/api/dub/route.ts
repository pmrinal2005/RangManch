/**
 * One dubbing job: create, start, then report status. Every call is short; the
 * page does the waiting, so nothing here outlives a serverless function.
 * There is no upstream "cancel", so cancelling is the page no longer asking.
 */
import { z } from "zod";
import { LangSchema } from "@/lib/contracts";
import { dubCredits, MAX_DUB_SECONDS } from "@/lib/export/dubLimits";
import { dubCode, JobRef, maxBytes } from "@/server/dubbing";
import { sfetch } from "@/server/sarvam";
import { DAILY_CREDITS, ipScope, reserveCount, reserveCredits } from "@/server/store";
import { owns, reply, seal, sign, withKey } from "@/server/studio";

export const maxDuration = 45;
const DAILY_DUBS = 2;

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), seconds: z.number().positive(), source: LangSchema, target: LangSchema, speakers: z.number().int().min(1).max(10), name: z.string().max(100) }),
  JobRef.extend({ action: z.literal("start") }),
  JobRef.extend({ action: z.literal("status"), target: LangSchema, nudge: z.boolean().optional() }),
]);

interface Live {
  data?: { status?: string; progress?: number; current_step_label?: string; error_message?: string | null };
}
interface Exports {
  data?: { exports?: { target_language?: string; export_type?: string; status?: string; download_url?: string }[] };
}

export function POST(req: Request) {
  return withKey(req, async (key) => {
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return reply(422, { error: "rejected" });
    const body = parsed.data;

    if (body.action === "create") {
      const seconds = Math.ceil(body.seconds);
      if (seconds > MAX_DUB_SECONDS) return reply(413, { error: "too-long" });
      if (body.source === body.target) return reply(422, { error: "rejected" });
      if (!key.own) {
        // A single job larger than the whole shared day is refused before it is counted.
        if (dubCredits(seconds) > DAILY_CREDITS) return reply(402, { error: "quota" });
        await reserveCount(false, `dub:${ipScope(req)}`, DAILY_DUBS);
        await reserveCredits(false, dubCredits(seconds));
      }
      const res = (await sfetch(key, "/dubbing/jobs", {
        once: true,
        json: {
          src_lang: dubCode(body.source),
          target_langs: [dubCode(body.target)],
          export_options: ["video", "srt"],
          voice_cloning: true,
          num_speakers: body.speakers,
          job_name: body.name,
          editor_flow: false,
        },
      })) as { data?: { job_id?: string; upload_url?: string | null } };
      const jobId = res.data?.job_id;
      const url = res.data?.upload_url;
      if (!jobId || !url) return reply(503, { error: "unavailable" });
      return Response.json({
        jobId,
        token: sign(key, `dub:${jobId}`),
        upload: seal(key, { url, max: maxBytes(seconds) }),
        // Only the visitor's own job may be uploaded to directly; the shared key goes through the size check.
        direct: key.own ? url : null,
      });
    }

    const { jobId, token } = body;
    if (!owns(key, `dub:${jobId}`, token)) return reply(403, { error: "not-yours" });
    const job = `/dubbing/jobs/${encodeURIComponent(jobId)}`;

    if (body.action === "start") {
      await sfetch(key, `${job}/start`);
      return Response.json({ started: true });
    }

    const live = ((await sfetch(key, `${job}/live-status`, { method: "GET", timeoutMs: 15_000 })) as Live).data ?? {};
    const state = String(live.status ?? "queued").toLowerCase();
    let video = false;
    let srt = false;
    let failed = state === "failed" || state === "deleted";
    if (state === "completed" || state === "partial_failure") {
      const list = ((await sfetch(key, `${job}/export-status?limit=50`, { method: "GET", timeoutMs: 15_000 })) as Exports).data?.exports ?? [];
      const mine = list.filter((x) => x.target_language === dubCode(body.target));
      const done = (type: string) => mine.some((x) => x.export_type === type && x.status === "completed" && x.download_url);
      video = done("video");
      srt = done("srt");
      failed = !video && mine.some((x) => x.export_type === "video" && x.status === "failed");
      if (!video && state === "partial_failure" && !mine.some((x) => x.export_type === "video")) failed = true;
      // The dub is done but nothing was exported: ask for the files once (no re-dubbing, no new charge).
      if (!video && !failed && body.nudge) await sfetch(key, `${job}/export-all?target_lang=${dubCode(body.target)}`).catch(() => undefined);
    }
    return Response.json({
      state: failed ? "failed" : video ? "ready" : state,
      progress: Math.max(0, Math.min(100, Number(live.progress) || 0)),
      step: String(live.current_step_label ?? "").slice(0, 60),
      message: failed ? String(live.error_message ?? "").slice(0, 200) : "",
      srt,
    });
  });
}
