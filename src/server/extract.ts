/** One page through Sarvam Document AI Extract (basic mode), keeping the box of every rule. */
import { ExtractionSchema, type Extraction, type PageBox } from "@/lib/contracts";
import { bcp47, sfetch, SarvamError, type Key } from "./sarvam";

const SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string", description: "The heading of the page, exactly as printed" },
    rules: {
      type: "array",
      description: "Every rule, instruction, tip or lesson on the page, in order. Safety, work, behaviour, health or language rules all count.",
      items: {
        type: "object",
        properties: {
          text: { type: "string", description: "The instruction copied word for word" },
          consequence: { type: "string", description: "What the page says happens if the rule is broken, word for word. Empty if the page does not say." },
        },
      },
    },
    // Kept apart from the rules: asked for inside a rule, it moved the rule's box onto the wrong line.
    explanations: {
      type: "array",
      description: "Smaller explanatory lines printed under a rule, if the page has any. One entry per explanation.",
      items: {
        type: "object",
        properties: {
          rule_number: { type: "integer", description: "Which rule it explains, counting from 1" },
          words: { type: "string", description: "The explanation copied word for word" },
        },
      },
    },
  },
};

interface Annotated {
  sources?: { page_num?: number; bbox_norm?: number[]; region_norm?: number[] }[];
}

/** Width over height, read from the file header. No image library. */
function aspectOf(bytes: Buffer): number {
  if (bytes.length > 24 && bytes.readUInt32BE(0) === 0x89504e47) return bytes.readUInt32BE(16) / bytes.readUInt32BE(20) || 0.707;
  for (let i = 2; bytes[0] === 0xff && i + 9 < bytes.length; ) {
    const marker = bytes[i + 1];
    if (marker >= 0xc0 && marker <= 0xc3) return bytes.readUInt16BE(i + 7) / bytes.readUInt16BE(i + 5) || 0.707;
    i += 2 + bytes.readUInt16BE(i + 2);
  }
  return 0.707; // A4, for PDF
}

/** [left, top, right, bottom] from the service; the app wants [x, y, width, height]. */
function boxOf(a: Annotated | undefined): PageBox {
  // Some sources carry only the wider region box.
  const b = a?.sources?.[0]?.bbox_norm ?? a?.sources?.[0]?.region_norm;
  if (!b || b.length !== 4) return [0, 0, 1, 1];
  const c = (n: number) => Math.max(0, Math.min(1, n));
  return [c(b[0]), c(b[1]), c(b[2] - b[0]), c(b[3] - b[1])];
}

export async function readPage(key: Key, file: Blob, id: string, language?: string): Promise<{ extraction: Extraction; consequences: Record<string, string>; details: Record<string, string> }> {
  const bytes = Buffer.from(await file.arrayBuffer());
  const name = file.type === "application/pdf" ? "page.pdf" : file.type === "image/png" ? "page.png" : "page.jpg";
  const job = (await sfetch(key, "/doc-ai/v1/job/extract", {
    form: () => {
      const f = new FormData();
      f.set("file", new Blob([bytes], { type: file.type }), name);
      f.set("schema", JSON.stringify(SCHEMA));
      f.set("mode", "basic");
      // Without a hint the service assumes an Indic script; the docs ask for en-IN on English pages.
      if (language) f.set("language", bcp47(language));
      return f;
    },
  })) as { job_id?: string };
  if (!job.job_id) throw new SarvamError(502, "no job id");

  const until = Date.now() + 35_000;
  let status = "pending";
  while (!["completed", "partially_completed"].includes(status)) {
    if (Date.now() > until || status === "failed" || status === "rejected") throw new SarvamError(502, `extract ${status}`);
    await new Promise((r) => setTimeout(r, 2500));
    status = ((await sfetch(key, `/doc-ai/v1/job/${job.job_id}/status`, { method: "GET" })) as { status: string }).status;
  }
  const out = (await sfetch(key, `/doc-ai/v1/job/${job.job_id}/results`, { method: "GET" })) as {
    result?: { title?: string; rules?: { text?: string; consequence?: string }[]; explanations?: { rule_number?: number; words?: string }[] };
    annotations?: { rules?: { text?: Annotated; consequence?: Annotated }[] };
  };

  const consequences: Record<string, string> = {};
  /** Supporting lines: context for the quiz and its marking. The rule cards keep the rule itself. */
  const details: Record<string, string> = {};
  const stated: { text: string; box: PageBox; style: "body" }[] = [];
  // A watermark or a ruled table can make the reader report one row twice.
  const seen = new Set<string>();
  const repeated = (text: string) => {
    const k = text.toLowerCase().replace(/[\s\p{P}]+/gu, "");
    return seen.has(k) || !seen.add(k);
  };
  const rules = (out.result?.rules ?? [])
    .map((r, i) => ({ r, n: i + 1, source: out.annotations?.rules?.[i]?.text, after: out.annotations?.rules?.[i]?.consequence }))
    .filter(({ r, source }) => r.text?.trim() && (source?.sources?.[0]?.page_num ?? 1) === 1)
    .filter(({ r }) => !repeated(r.text!))
    .slice(0, 12)
    .map(({ r, n, source, after }, i) => {
      const ruleId = `rule-${i + 1}`;
      // Numbered as the reader listed them, before repeats and other pages were dropped.
      const detail = out.result?.explanations?.find((e) => e.rule_number === n)?.words?.trim();
      if (detail) details[ruleId] = detail.slice(0, 300);
      if (r.consequence?.trim()) {
        consequences[ruleId] = r.consequence.trim().slice(0, 300);
        if (after?.sources?.length) stated.push({ text: consequences[ruleId], box: boxOf(after), style: "body" });
      }
      return { id: ruleId, text: r.text!.trim().slice(0, 400), page: 1, box: boxOf(source) };
    });
  const title = out.result?.title?.trim();
  const extraction = ExtractionSchema.parse({
    id,
    sample: false,
    page: {
      number: 1,
      aspect: aspectOf(bytes),
      blocks: [...(title ? [{ text: title.slice(0, 400), box: [0.05, 0.03, 0.9, 0.06], style: "title" }] : []), ...rules.map((r) => ({ text: r.text, box: r.box, style: "rule" })), ...stated],
    },
    rules,
  });
  return { extraction, consequences, details };
}
