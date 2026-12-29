/**
 * Safety Drill character intros. This only ever inserts lines in front of rule
 * lines: the rules' own lines are passed through untouched, in the same order.
 */
import type { Lang, Scene } from "../contracts";

export interface Lead {
  ruleId: string;
  who: string;
  lead: string;
}

const KEY = "rm-drill-intros";
export const introsOn = () => {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
};
export const saveIntros = (on: boolean) => {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // Private windows may refuse; the choice lasts for this visit.
  }
};

export const isLead = (lineId: string) => lineId.endsWith("-lead");
export const leadId = (lang: Lang, ruleId: string) => `${lang}-${ruleId.slice(0, 30)}-lead`;

export function decorate(scenes: Record<string, Scene>, lang: Lang | null, leads: Map<string, Lead>, on: boolean, ready: (id: string) => boolean): Record<string, Scene> {
  let out = scenes;
  for (const [key, scene] of Object.entries(scenes)) {
    if (!scene.slot.startsWith("scene-")) continue;
    const plain = scene.lines.filter((l) => !isLead(l.id));
    const lines: Scene["lines"] = [];
    let last: string | undefined;
    for (const line of plain) {
      const rule = line.sourcePath;
      const lead = on && lang && rule && rule !== last ? leads.get(rule) : undefined;
      if (lead && ready(leadId(lang!, rule!))) lines.push({ id: leadId(lang!, rule!), who: lead.who, text: lead.lead, emotion: "happy", sourcePath: rule });
      lines.push(line);
      last = rule;
    }
    if (lines.length === scene.lines.length && lines.every((l, i) => l.id === scene.lines[i].id)) continue;
    // Whoever gives the intro has to be on stage.
    const place = [...scene.place];
    for (const l of lines) {
      if (isLead(l.id) && !place.some((p) => p.ref === l.who)) place.push({ ref: l.who, x: place.length % 2 ? 290 : 70, y: 520, scale: 0.7, flip: place.length % 2 === 1, z: 9, rot: 0, emotion: "happy", enter: "none", travel: 0 });
    }
    if (out === scenes) out = { ...scenes };
    out[key] = { ...scene, lines, place: place.slice(0, 12) };
  }
  return out;
}
