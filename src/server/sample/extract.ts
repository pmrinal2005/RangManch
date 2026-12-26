import { SAMPLE_PAGE } from "@/fixtures/stories";
import { ACCEPTED_TYPES, MAX_PAGE_BYTES } from "@/lib/upload";
import { context, readForm, reject, sleep } from "@/server/mock";

export async function POST(req: Request) {
  const { sims } = context(req);
  if (sims.has("extract")) return reject(503);
  const form = await readForm(req);
  const file = form?.get("file");
  if (form?.get("sample") !== "true") {
    if (!(file instanceof Blob)) return reject(422, "file");
    if (!ACCEPTED_TYPES.includes(file.type)) return reject(422, "file.type");
    if (file.size > MAX_PAGE_BYTES) return reject(422, "file.size");
  }
  await sleep(1500);
  // Pages cannot be read here, so every upload returns the marked sample page.
  return Response.json({ extraction: sims.has("no-rules") ? { ...SAMPLE_PAGE, rules: [] } : SAMPLE_PAGE });
}
