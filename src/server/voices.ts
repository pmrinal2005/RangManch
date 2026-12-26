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
