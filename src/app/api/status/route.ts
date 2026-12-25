import type { Status } from "@/lib/contracts";
import { context, readQuota } from "@/server/mock";

export async function POST(req: Request) {
  const { sims } = context(req);
  const quota = sims.has("402") ? { left: 0, total: 3 } : await readQuota();
  // List a product here only once it is really wired in, for example { voice: "Product name" }.
  const body: Status = { quota, products: {}, sample: true };
  return Response.json(body);
}
