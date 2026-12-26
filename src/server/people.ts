/** Humans are never generated: they come from the hand-built rig, at no drawing cost. */
import { AssetSchema, type Asset } from "@/lib/contracts";
import { buildRig } from "@/lib/render/rig";

const SKIN = ["#C98F65", "#B87A52", "#D9A578", "#A86B45"];
const TOPS = ["#E4572E", "#2F9C7C", "#6C5CE7", "#2563B8", "#D9456F", "#F2A03D"];

export function rigFor(e: { id: string; nameEn: string; gender: string; age: string }, safetyVest = false): Asset {
  const seed = [...e.id].reduce((n, c) => n + c.charCodeAt(0), 0);
  const female = e.gender === "female";
  return AssetSchema.parse({
    ...buildRig({
      id: e.id,
      name: e.nameEn.slice(0, 60) || "person",
      kind: e.age === "child" ? "child" : "adult",
      skin: SKIN[seed % SKIN.length],
      hair: "#2B1B17",
      hairStyle: female ? (e.age === "child" ? "braids" : "scarf") : "short",
      top: TOPS[seed % TOPS.length],
      bottom: "#3B3557",
      outfit: safetyVest ? "vest" : female || seed % 2 ? "kurta" : "shirt",
      arm: "rest",
    }),
    id: e.id,
    reviewed: true,
  });
}
