/**
 * Serves the landing page clips from `landing-videos/` (kept outside `public/`) at
 * "/landing/<name>.mp4". The clips are read at build time and then served as static
 * files, so add or replace them before building. See landing-videos/INSTRUCTIONS.md.
 */
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";

const FILES = ["landing_page.mp4", "section1.mp4", "section2.mp4", "section3.mp4", "section4.mp4", "section5.mp4"];

export const dynamic = "force-static";
export const dynamicParams = false;

const locate = (file: string) => path.join(process.cwd(), "landing-videos", file);

export function generateStaticParams() {
  const found = FILES.filter((file) => existsSync(locate(file)));
  const missing = FILES.filter((file) => !found.includes(file));
  if (missing.length) console.warn(`[landing-videos] missing, their sections stay dark: ${missing.join(", ")}`);
  return found.map((file) => ({ file }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (!FILES.includes(file) || !existsSync(locate(file))) return new Response("Not found", { status: 404 });
  const bytes = await readFile(locate(file));
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": "video/mp4", "Content-Length": String(bytes.length) },
  });
}
