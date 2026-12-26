// Offline check of the blind-test option lists. Free.  node scripts/verify-confusables.mjs
import { readFileSync } from "node:fs";
import { importTs } from "./lib.mjs";

const { clefOptions, isBlockedConfusable } = await importTs("src/server/clef.ts");
let failed = 0;
const check = (name, ok) => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
};
for (const s of JSON.parse(readFileSync("scripts/calibration/subjects.json", "utf8"))) {
  const o = clefOptions(s.name, s.confusables);
  check(`${s.name}: six unique, unblocked options`, o.length === 6 && new Set(o).size === 6 && o.every((w) => w === s.name || !isBlockedConfusable(s.name, w)));
}
for (const [a, b] of [["peacock", "turkey"], ["sitar", "banjo"], ["bucket", "cup"], ["clay pot", "vase"], ["buffalo", "goat"], ["elephant", "rhinoceros"], ["dog", "puppy"], ["hand pump", "tap"]]) check(`blocked: ${a} / ${b}`, isBlockedConfusable(a, b) && isBlockedConfusable(b, a));
for (const [a, b] of [["auto-rickshaw", "car"], ["elephant", "cow"], ["umbrella", "mushroom"], ["bicycle", "motorcycle"], ["dog", "dog house"]]) check(`kept: ${a} / ${b}`, !isBlockedConfusable(a, b));
process.exit(failed ? 1 : 0);
