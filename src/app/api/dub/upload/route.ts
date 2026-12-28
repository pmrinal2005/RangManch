/**
 * Relays the reel to Sarvam's signed storage URL in pieces that fit a serverless
 * request. One piece is a plain upload; several are Azure block uploads.
 * The URL arrives encrypted, exactly as Sarvam gave it, so this cannot be aimed elsewhere.
 */
import { UPLOAD_CHUNK as CHUNK } from "@/lib/export/dubLimits";
import { reply, unseal, withKey } from "@/server/studio";

export const maxDuration = 60;
const blockId = (i: number) => Buffer.from(`rm-${String(i).padStart(5, "0")}`).toString("base64");

export function POST(req: Request) {
  return withKey(req, async (key) => {
    const target = unseal<{ url: string; max: number }>(key, req.headers.get("x-rm-upload") ?? "");
    const index = Number(req.headers.get("x-rm-index"));
    const count = Number(req.headers.get("x-rm-count"));
    const type = req.headers.get("x-rm-type") === "video/mp4" ? "video/mp4" : "video/webm";
    const piece = Buffer.from(await req.arrayBuffer());
    if (!target || !Number.isInteger(index) || !Number.isInteger(count) || count < 1 || index < 0 || index >= count || !piece.length || piece.length > CHUNK) return reply(422, { error: "rejected" });
    // Every piece but the last is full size, so the offset is known without trusting the page.
    if (index * CHUNK + piece.length > target.max) return reply(413, { error: "too-long" });
    const url = new URL(target.url);
    const standIn = Boolean(process.env.SARVAM_BASE_URL);
    if (url.protocol !== "https:" && !standIn) return reply(422, { error: "rejected" });
    const put = async (suffix: string, body: BodyInit, headers: Record<string, string>) => {
      const res = await fetch(target.url + suffix, { method: "PUT", body, headers, signal: AbortSignal.timeout(50_000), redirect: "error" });
      if (!res.ok) throw new Error(`upload ${res.status}`);
    };
    const join = url.search ? "&" : "?";
    if (count === 1) await put("", piece, { "content-type": type, "x-ms-blob-type": "BlockBlob" });
    else {
      await put(`${join}comp=block&blockid=${encodeURIComponent(blockId(index))}`, piece, {});
      if (index === count - 1) {
        const xml = `<?xml version="1.0" encoding="utf-8"?><BlockList>${Array.from({ length: count }, (_, i) => `<Latest>${blockId(i)}</Latest>`).join("")}</BlockList>`;
        await put(`${join}comp=blocklist`, xml, { "content-type": "application/xml", "x-ms-blob-content-type": type });
      }
    }
    return Response.json({ ok: true });
  });
}
