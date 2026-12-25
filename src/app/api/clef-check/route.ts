import { context, readForm, reject, sleep } from "@/server/mock";

export async function POST(req: Request) {
  const { sims } = context(req);
  const image = (await readForm(req))?.get("image");
  if (!(image instanceof Blob) || image.type !== "image/png") return reject(422, "image");
  await sleep(500);
  return Response.json({ ok: !sims.has("clef") });
}
