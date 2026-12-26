// Shared by the smoke test and the bake-off. Run from the project root.
import { readFileSync, existsSync } from "node:fs";
import { deflateSync } from "node:zlib";
import ts from "typescript";

export function apiKey() {
  let key = process.env.SARVAM_API_KEY;
  for (const f of [".env.local", ".env"]) {
    if (!key && existsSync(f)) key = readFileSync(f, "utf8").match(/^SARVAM_API_KEY=["']?([^"'\r\n]+)/m)?.[1];
  }
  if (!key) {
    console.error("Set SARVAM_API_KEY (environment, .env.local or .env) and run again.");
    process.exit(1);
  }
  return key;
}

export async function sarvam(path, { method = "POST", json, form } = {}) {
  const started = Date.now();
  const res = await fetch(`https://api.sarvam.ai${path}`, {
    method,
    headers: { "api-subscription-key": apiKey(), ...(json ? { "content-type": "application/json" } : {}) },
    body: form ?? (json ? JSON.stringify(json) : undefined),
    signal: AbortSignal.timeout(90_000),
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, body, seconds: (Date.now() - started) / 1000 };
}

/** The app's own TypeScript, turned into a browser/Node ES module. Type imports vanish. */
export function transpile(file) {
  const out = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  return out.replace(/(from\s+["'])(\.\.?\/[^"']+?)(["'])/g, "$1$2.ts$3");
}

export const importTs = (file) => import(`data:text/javascript;base64,${Buffer.from(transpile(file)).toString("base64")}`);

/** A 256x256 test PNG (black disc on white), encoded by hand. */
export function testPng() {
  const n = 256;
  const raw = Buffer.alloc((n * 3 + 1) * n, 255);
  for (let y = 0; y < n; y++) {
    raw[y * (n * 3 + 1)] = 0;
    for (let x = 0; x < n; x++) if ((x - 128) ** 2 + (y - 128) ** 2 < 80 ** 2) raw.fill(20, y * (n * 3 + 1) + 1 + x * 3, y * (n * 3 + 1) + 4 + x * 3);
  }
  const table = Array.from({ length: 256 }, (_, i) => {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (b) => (b.reduce((c, v) => table[(c ^ v) & 255] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(n, 0);
  head.writeUInt32BE(n, 4);
  head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
