/** Script, subtitle and data formats. All UTF-8. */
import type { ExportDoc, Section } from "./model";

const lines = (s: Section) => s.parts.flatMap((p) => p.cues);
const said = (speaker: string | null, text: string) => (speaker ? `${speaker}: ${text}` : text);
/** Lets Windows editors and players recognise Indic text as UTF-8. */
export const BOM = "\uFEFF";

export function toText(doc: ExportDoc): string {
  const h = doc.headings;
  const out = [doc.title, "=".repeat(24), doc.brief, "", `${h.language}: ${doc.languageName}`, `${h.cast}: ${doc.cast.join(", ")}`];
  if (doc.notice) out.push(doc.notice);
  for (const s of doc.sections) {
    out.push("", `[${s.heading}]`);
    for (const c of lines(s)) out.push(said(c.speaker, c.text));
  }
  return out.join("\n") + "\n";
}

const md = (s: string) => s.replace(/\s+/g, " ").replace(/([\\`*_[\]<>#|])/g, "\\$1");

export function toMarkdown(doc: ExportDoc): string {
  const h = doc.headings;
  const out = [`# ${md(doc.title)}`, "", `> ${md(doc.brief)}`, "", `**${h.language}:** ${doc.languageName}  `, `**${h.cast}:** ${doc.cast.map(md).join(", ")}`];
  if (doc.notice) out.push("", `_${md(doc.notice)}_`);
  for (const s of doc.sections) {
    out.push("", `## ${s.heading}`, "");
    for (const c of lines(s)) out.push(s.id === "choice" ? `➡️ **${md(c.text)}**` : c.speaker ? `**${md(c.speaker)}:** ${md(c.text)}` : md(c.text), "");
    if (out[out.length - 1] === "") out.pop();
  }
  return out.join("\n") + "\n";
}

export function timestamp(ms: number, mark: "," | "."): string {
  const t = Math.max(0, Math.round(ms));
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${p(Math.floor(t / 3_600_000))}:${p(Math.floor(t / 60_000) % 60)}:${p(Math.floor(t / 1000) % 60)}${mark}${p(t % 1000, 3)}`;
}

const cuesOf = (doc: ExportDoc) =>
  doc.sections.flatMap((s) => lines(s).map((c) => ({ ...c, label: s.id === "choice" ? `${s.heading}: ${c.text}` : said(c.speaker, c.text) })));

export function toSrt(doc: ExportDoc): string {
  return cuesOf(doc)
    .map((c, i) => `${i + 1}\n${timestamp(c.startMs, ",")} --> ${timestamp(c.endMs, ",")}\n${c.label.replace(/\s*\n\s*/g, " ")}\n`)
    .join("\n");
}

export function toVtt(doc: ExportDoc): string {
  const safe = (s: string) => s.replace(/\s*\n\s*/g, " ").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  // A NOTE is read by people, not shown by players. It may not contain an arrow.
  const about = [doc.title, doc.brief, `${doc.headings.language}: ${doc.languageName}`, `${doc.headings.cast}: ${doc.cast.join(", ")}`, doc.notice ?? ""].filter(Boolean).map(safe).join("\n");
  return `WEBVTT\nKind: captions\nLanguage: ${doc.language}\n\nNOTE\n${about}\n\n${cuesOf(doc)
    .map((c) => `${timestamp(c.startMs, ".")} --> ${timestamp(c.endMs, ".")}\n${safe(c.label)}\n`)
    .join("\n")}`;
}

export function toJson(doc: ExportDoc): string {
  return JSON.stringify(
    {
      title: doc.title,
      brief: doc.brief,
      language: { code: doc.language, name: doc.languageName },
      mode: doc.mode,
      aspectRatio: doc.aspect,
      notice: doc.notice ?? undefined,
      cast: doc.cast,
      chosenPath: { verdict: doc.verdict, label: doc.choice },
      choices: doc.choices,
      durationMs: Math.round(doc.totalMs),
      sections: doc.sections.map((s) => ({
        id: s.id,
        heading: s.heading,
        lines: lines(s).map((c) => ({ speaker: c.speaker, text: c.text, startMs: Math.round(c.startMs), endMs: Math.round(c.endMs) })),
      })),
    },
    null,
    2,
  );
}
