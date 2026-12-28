/**
 * Bulbul v4 Flash personas, copied from the catalog at
 * docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/voices (Dec 2026).
 * Gender and age are inferred from the names; have a speaker audition them.
 */
import type { Lang } from "@/lib/contracts";

interface Voices {
  narrator: string;
  female: string[];
  male: string[];
  child?: string[];
}

export const VOICES: Record<Lang, Voices> = {
  hi: { narrator: "simran_hi_narration", female: ["ritu_hi_conversation", "roopa_hi_conversational"], male: ["aayan_hi_conversational", "rahul_hi_conversational"], child: ["chhavi_hi_kids", "kunal_hi_kids"] },
  en: { narrator: "sarang_en_narration", female: ["roopa_en_conversational", "amelia_en_conversational"], male: ["dev_en_conversational", "girish_en_documentary"], child: ["nupur_en_kids"] },
  bn: { narrator: "arnab_bn_conversation", female: ["roopa_bn_conversational"], male: ["bimal_bn_suspense", "arnab_bn_conversation"] },
  ta: { narrator: "vijay_ta_narration", female: ["meenakshi_ta_narration", "nila_ta_customer", "thenmozhi_ta_customer"], male: ["aravind_ta_ads", "arun_ta_customer"] },
  te: { narrator: "venkat_te_narration", female: ["kavitha_te_conversation", "pooja_te_conversation"], male: ["tarun_te_narration", "charan_te_companion"] },
  mr: { narrator: "soham_mr_narration", female: ["ishita_mr_conversational", "neha_mr_narration"], male: ["nilesh_mr_conversation", "mukul_mr_stories"] },
  gu: { narrator: "pooja_gu_conversational", female: ["pooja_gu_customer", "pooja_gu_conversational"], male: ["bhavik_gu_conversation"] },
  kn: { narrator: "chaitra_kn_narration", female: ["sahana_kn_customer", "spoorthi_kn_customer"], male: ["chetan_kn_conversation", "darshan_kn_customer"] },
  ml: { narrator: "anagha_ml_companion", female: ["nimisha_ml_companion"], male: ["midhun_ml_companion", "sreejith_ml_customer"] },
  pa: { narrator: "harpreet_pa_narration", female: ["harpreet_pa_narration"], male: ["anand_pa_conversation", "jaspal_pa_banking"] },
  or: { narrator: "debasish_or_narration", female: ["barsha_or_stories", "ipsita_or_customer"], male: ["manas_or_customer", "ashis_or_customer"] },
};

export const PERSONAS = ["playful", "calm", "booming", "urgent", "gentle", "wise"] as const;
export type Persona = (typeof PERSONAS)[number];

/** Pace and pitch give each role its own way of speaking. */
const STYLE: Record<Persona, { pace: number; pitch: number }> = {
  playful: { pace: 1.12, pitch: 0.08 },
  calm: { pace: 0.92, pitch: -0.02 },
  booming: { pace: 0.9, pitch: -0.14 },
  urgent: { pace: 1.18, pitch: 0.03 },
  gentle: { pace: 0.98, pitch: 0.02 },
  wise: { pace: 0.86, pitch: -0.08 },
};

export interface CastMember {
  id: string;
  gender?: string;
  age?: string;
  persona?: string;
  size?: string;
}

export interface CastVoice {
  speaker: string;
  pace: number;
  pitch: number;
}

/**
 * The same character gets the same voice in every chapter and, because it comes
 * from the cast list and not the language, keeps its character after a switch.
 * A large cast reuses speakers with a shifted pace and pitch.
 */
export function castVoice(lang: Lang, who: string, cast: CastMember[]): CastVoice {
  const speaker = voiceFor(lang, who, cast);
  const index = cast.findIndex((c) => c.id === who);
  // The narrator stays level and unhurried, so description never sounds like dialogue.
  if (index < 0) return { speaker, pace: 0.96, pitch: 0 };
  const me = cast[index];
  const persona: Persona = (PERSONAS as readonly string[]).includes(me.persona ?? "")
    ? (me.persona as Persona)
    : me.age === "child"
      ? "playful"
      : me.size === "large"
        ? "booming"
        : PERSONAS[[0, 4, 1][index % 3]];
  const reused = cast.slice(0, index).filter((c) => voiceFor(lang, c.id, cast) === speaker).length;
  const shift = reused ? (reused % 2 ? 1 : -1) * Math.ceil(reused / 2) : 0;
  const clamp = (n: number, min: number, max: number) => Math.round(Math.min(max, Math.max(min, n)) * 100) / 100;
  return { speaker, pace: clamp(STYLE[persona].pace + shift * 0.07, 0.7, 1.35), pitch: clamp(STYLE[persona].pitch + shift * 0.07, -0.3, 0.3) };
}

export function voiceFor(lang: Lang, who: string, cast: { id: string; gender?: string; age?: string }[]): string {
  const set = VOICES[lang];
  const index = cast.findIndex((c) => c.id === who);
  if (index < 0) return set.narrator;
  const me = cast[index];
  const pool = (c: { gender?: string; age?: string }) => (c.age === "child" && set.child ? set.child : c.gender === "female" ? set.female : set.male);
  const mine = pool(me);
  // Characters who share a pool get different voices while there are enough.
  const before = cast.slice(0, index).filter((c) => pool(c) === mine).length;
  return mine[before % mine.length];
}
