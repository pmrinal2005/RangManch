import { keyFrom, SarvamError, sfetch } from "@/server/sarvam";
import { failure } from "@/server/route";

export const dynamic = "force-dynamic";

/** Checks the visitor's own key by listing models, which costs no credits. */
export async function POST(req: Request) {
  const key = keyFrom(req);
  if (!key?.own) return Response.json({ field: "key" }, { status: 422 });
  try {
    await sfetch(key, "/v2/models", { method: "GET", timeoutMs: 10_000 });
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof SarvamError && [401, 403].includes(e.status)) return Response.json({ ok: false });
    return failure(e);
  }
}
