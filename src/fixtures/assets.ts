import type { z } from "zod";
import { AssetSchema, type Asset, type Shape } from "@/lib/contracts";
import { buildRig } from "@/lib/render/rig";

/**
 * Original drawings for the sample stories, written as plain data. They go
 * through the same schema as anything a server would return.
 */
type AssetInput = z.input<typeof AssetSchema>;
const n = (v: number) => +v.toFixed(1);

function peacock(): AssetInput {
  const cx = 104;
  const cy = 156;
  const parts: AssetInput["parts"] = [];
  const count = 11;
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < count - row; i++) {
      const spread = 150;
      const a = ((-90 - spread / 2 + (spread * (i + row * 0.5)) / (count - 1)) * Math.PI) / 180;
      const len = row ? 98 : 134;
      const x = cx + Math.cos(a) * len;
      const y = cy + Math.sin(a) * len;
      const px = -Math.sin(a);
      const py = Math.cos(a);
      const wide = row ? 13 : 16;
      const midX = cx + Math.cos(a) * len * 0.72;
      const midY = cy + Math.sin(a) * len * 0.72;
      const tipX = cx + Math.cos(a) * (len + 16);
      const tipY = cy + Math.sin(a) * (len + 16);
      const eye = (r: number, fill: string): Shape => ({ t: "circle", x: n(x - Math.cos(a) * 4), y: n(y - Math.sin(a) * 4), r, fill, stroke: "none" });
      parts.push({
        id: `feather-${row}-${i}`,
        z: row * 0.5 + i * 0.01,
        motion: "sway",
        pivot: [cx, cy],
        amp: 0.7,
        shapes: [
          {
            t: "path",
            d: `M${cx} ${cy}Q${n(midX + px * wide)} ${n(midY + py * wide)} ${n(x + px * wide * 0.8)} ${n(y + py * wide * 0.8)}Q${n(tipX + px * 6)} ${n(tipY + py * 6)} ${n(tipX)} ${n(tipY)}Q${n(tipX - px * 6)} ${n(tipY - py * 6)} ${n(x - px * wide * 0.8)} ${n(y - py * wide * 0.8)}Q${n(midX - px * wide)} ${n(midY - py * wide)} ${cx} ${cy}Z`,
            fill: row ? "#4FB286" : "#2F9C7C",
            sw: 2.5,
          },
          eye(row ? 9 : 10.5, "secondary"),
          eye(row ? 5.5 : 6.5, "#1D4E9E"),
        ],
      });
    }
  }
  parts.push(
    { id: "legs", z: 2, shapes: [{ t: "path", d: "M94 196V226M94 226l-9 5M94 226l9 5M116 196V226M116 226l-9 5M116 226l9 5", stroke: "#B8692B", sw: 5 }] },
    {
      id: "body",
      z: 3,
      shapes: [
        { t: "path", d: "M66 168C64 128 84 112 96 104C102 84 104 70 108 62L136 66C136 84 138 100 142 118C152 150 142 204 104 206C78 206 66 190 66 168Z", fill: "#2563B8" },
        { t: "path", d: "M84 168C84 148 96 140 108 144C122 150 124 178 106 190C94 194 84 184 84 168Z", fill: "#4F8FE0", stroke: "none" },
      ],
    },
    {
      id: "apron",
      z: 4,
      shapes: [
        { t: "path", d: "M80 156Q106 168 138 150L142 186Q124 206 104 206Q84 206 74 188Z", fill: "secondary" },
        { t: "rect", x: 96, y: 174, w: 26, h: 17, r: 4, fill: "light", sw: 2.5 },
      ],
    },
    {
      id: "crest",
      z: 4.5,
      motion: "sway",
      pivot: [122, 40],
      amp: 1.6,
      shapes: [
        { t: "path", d: "M118 30L106 8M122 28L120 2M126 30L135 8", sw: 3 },
        { t: "circle", x: 105, y: 7, r: 5, fill: "accent", sw: 2.5 },
        { t: "circle", x: 120, y: 3, r: 5, fill: "secondary", sw: 2.5 },
        { t: "circle", x: 136, y: 7, r: 5, fill: "accent", sw: 2.5 },
      ],
    },
    { id: "head", z: 5, shapes: [{ t: "circle", x: 122, y: 50, r: 24, fill: "#2563B8" }, { t: "ellipse", x: 128, y: 48, rx: 13, ry: 11, fill: "light", stroke: "none" }] },
    {
      id: "spanner",
      z: 6,
      motion: "swing",
      pivot: [140, 142],
      amp: 0.6,
      shapes: [
        { t: "path", d: "M150 146L178 100L186 105L158 151Z", fill: "#C9D2DC", sw: 3 },
        { t: "path", d: "M172 100C166 90 172 78 184 78L182 90L190 95L199 87C204 98 196 109 186 107Z", fill: "#C9D2DC", sw: 3 },
        { t: "path", d: "M126 128C142 126 160 134 164 148C158 160 138 158 126 150Z", fill: "#1D4E9E" },
      ],
    },
  );
  return {
    id: "peacock",
    name: "Peacock",
    w: 210,
    h: 232,
    parts,
    face: { part: "head", eyes: [{ x: 129, y: 47, r: 6 }], mouth: { x: 143, y: 54, w: 25, kind: "beak" } },
  };
}

function wheel(id: string, x: number, y: number, r: number): AssetInput["parts"][number] {
  const spokes = Array.from({ length: 5 }, (_, i) => {
    const a = (i * Math.PI) / 5;
    return `M${n(x - Math.cos(a) * r)} ${n(y - Math.sin(a) * r)}L${n(x + Math.cos(a) * r)} ${n(y + Math.sin(a) * r)}`;
  }).join("");
  return {
    id,
    z: 1,
    motion: "spin",
    pivot: [x, y],
    amp: 0.8,
    shapes: [
      { t: "circle", x, y, r, fill: "#FFFFFF", stroke: "none" },
      { t: "path", d: spokes, sw: 1.8 },
      { t: "circle", x, y, r, sw: 6.5 },
      { t: "circle", x, y, r: 5, fill: "secondary", sw: 2.5 },
    ],
  };
}

const cycle: AssetInput = {
  id: "cycle",
  name: "Cycle",
  w: 220,
  h: 142,
  parts: [
    wheel("wheel-back", 46, 98, 38),
    wheel("wheel-front", 174, 98, 38),
    {
      id: "frame",
      z: 2,
      shapes: [
        { t: "path", d: "M46 98L84 46H146L102 98ZM84 46L102 98M146 46L174 98M140 26L146 46", stroke: "ink", sw: 11 },
        { t: "path", d: "M46 98L84 46H146L102 98ZM84 46L102 98M146 46L174 98M140 26L146 46", stroke: "accent", sw: 5.5 },
        { t: "path", d: "M84 46L79 30", sw: 6 },
        { t: "path", d: "M62 30Q80 20 100 28Q92 36 62 34Z", fill: "ink" },
        { t: "path", d: "M140 26L122 20M140 26Q156 16 162 30", sw: 6 },
        { t: "circle", x: 102, y: 98, r: 9, fill: "secondary" },
        { t: "path", d: "M102 98L114 114M108 114h14", sw: 4 },
      ],
    },
    { id: "brake", z: 3, motion: "swing", pivot: [142, 30], amp: 1, shapes: [{ t: "path", d: "M142 30C158 46 150 62 164 70", stroke: "secondary", sw: 3.5 }, { t: "rect", x: 158, y: 68, w: 14, h: 9, r: 3, fill: "secondary", sw: 2.5 }] },
    { id: "basket", z: 4, shapes: [{ t: "path", d: "M152 38H196L188 68H160Z", fill: "secondary" }, { t: "path", d: "M156 48H193M158 58H190M168 38L170 68M181 38L179 68", sw: 2 }] },
  ],
};

const toolbox: AssetInput = {
  id: "toolbox",
  name: "Toolbox",
  w: 100,
  h: 72,
  parts: [
    { id: "tools", z: 0, shapes: [{ t: "path", d: "M26 34L20 8M64 34L74 6", sw: 5 }, { t: "rect", x: 66, y: 2, w: 18, h: 10, r: 3, fill: "#C9D2DC", sw: 2.5 }] },
    { id: "handle", z: 1, shapes: [{ t: "path", d: "M32 34V20Q32 14 40 14H58Q66 14 66 20V34", sw: 5 }] },
    { id: "box", z: 2, shapes: [{ t: "rect", x: 6, y: 30, w: 88, h: 40, r: 6, fill: "accent" }, { t: "path", d: "M6 46H94", sw: 3 }, { t: "rect", x: 42, y: 40, w: 16, h: 13, r: 3, fill: "secondary", sw: 2.5 }] },
  ],
};

const elephant: AssetInput = {
  id: "elephant",
  name: "Elephant",
  w: 246,
  h: 206,
  parts: [
    { id: "tail", z: 0, motion: "swing", pivot: [26, 92], amp: 1, shapes: [{ t: "path", d: "M28 90Q8 104 12 132", sw: 5 }, { t: "ellipse", x: 12, y: 138, rx: 6, ry: 9, fill: "ink" }] },
    { id: "legs-back", z: 1, shapes: [{ t: "rect", x: 62, y: 138, w: 30, h: 62, r: 9, fill: "#62749C" }, { t: "rect", x: 128, y: 138, w: 30, h: 62, r: 9, fill: "#62749C" }] },
    { id: "body", z: 2, shapes: [{ t: "ellipse", x: 96, y: 104, rx: 76, ry: 60, fill: "primary" }] },
    {
      id: "legs-front",
      z: 3,
      shapes: [
        { t: "rect", x: 38, y: 138, w: 32, h: 66, r: 9, fill: "primary" },
        { t: "rect", x: 104, y: 138, w: 32, h: 66, r: 9, fill: "primary" },
        { t: "path", d: "M44 200q4 -8 9 0q4 -8 10 0M110 200q4 -8 9 0q4 -8 10 0", stroke: "light", sw: 3 },
      ],
    },
    { id: "cloth", z: 3.5, shapes: [{ t: "path", d: "M58 50Q96 34 132 50L138 108Q96 124 52 108Z", fill: "accent" }, { t: "path", d: "M54 98Q96 114 137 98", stroke: "secondary", sw: 5 }, { t: "circle", x: 96, y: 76, r: 10, fill: "secondary", sw: 2.5 }] },
    { id: "trunk", z: 4, motion: "swing", pivot: [212, 92], amp: 0.45, shapes: [{ t: "path", d: "M196 70C232 78 236 116 226 142C222 156 232 164 240 156L246 166C230 184 206 172 208 146C212 122 206 112 190 108Z", fill: "primary" }, { t: "path", d: "M214 112l14 -4M213 126l14 -2M210 140l14 0", sw: 2.2 }] },
    { id: "head", z: 5, shapes: [{ t: "circle", x: 180, y: 78, r: 45, fill: "primary" }, { t: "path", d: "M200 112Q214 124 226 114Q216 110 208 100Z", fill: "light", sw: 3 }] },
    { id: "ear", z: 6, motion: "sway", pivot: [160, 58], amp: 2.2, shapes: [{ t: "path", d: "M164 42C130 22 106 54 118 90C126 116 156 116 164 92Z", fill: "#62749C" }, { t: "path", d: "M154 54C134 44 122 62 130 86C136 100 150 98 154 86Z", fill: "#E8A9A0", stroke: "none" }] },
  ],
  face: { part: "head", eyes: [{ x: 194, y: 66, r: 6 }], mouth: { x: 186, y: 104, w: 24, kind: "mouth" }, brows: true },
};

const umbrella: AssetInput = {
  id: "umbrella",
  name: "Umbrella",
  w: 190,
  h: 190,
  parts: [
    { id: "stick", z: 0, shapes: [{ t: "path", d: "M95 20V170Q95 184 108 184Q120 184 120 172", sw: 9 }, { t: "path", d: "M95 20V170Q95 184 108 184Q120 184 120 172", stroke: "secondary", sw: 4 }] },
    {
      id: "canopy",
      z: 1,
      motion: "sway",
      pivot: [95, 90],
      amp: 0.5,
      shapes: [
        { t: "path", d: "M6 96C10 40 52 14 95 14C138 14 180 40 184 96Q166 80 154 96Q140 78 124 96Q110 78 95 96Q80 78 66 96Q50 78 36 96Q22 80 6 96Z", fill: "accent" },
        { t: "path", d: "M66 96C66 52 82 22 95 14C108 22 124 52 124 96Q110 78 95 96Q80 78 66 96Z", fill: "secondary" },
        { t: "path", d: "M95 14V4", sw: 5 },
      ],
    },
  ],
};

const tree: AssetInput = {
  id: "tree",
  name: "Tree",
  w: 210,
  h: 290,
  parts: [
    { id: "trunk", z: 0, shapes: [{ t: "path", d: "M84 288C94 236 92 200 86 162H124C120 200 118 238 130 288Z", fill: "#8A5A3C" }, { t: "path", d: "M102 278V214M112 200v-26", sw: 2.5 }] },
    {
      id: "crown",
      z: 1,
      motion: "sway",
      pivot: [105, 180],
      amp: 0.6,
      shapes: [
        { t: "path", d: "M40 176C2 172 2 118 38 110C34 66 78 42 104 62C132 30 184 56 174 104C214 114 210 172 168 176C146 200 118 188 104 180C86 194 58 194 40 176Z", fill: "#3F7D5A" },
        { t: "path", d: "M58 128q14 -16 28 0M118 104q14 -16 28 0M96 150q14 -16 28 0", stroke: "#8CC79B", sw: 4 },
      ],
    },
  ],
};

const crow: AssetInput = {
  id: "crow",
  name: "Crow",
  w: 150,
  h: 134,
  parts: [
    { id: "tail", z: 0, motion: "sway", pivot: [40, 84], amp: 1.4, shapes: [{ t: "path", d: "M44 74L4 92L10 104L20 102L22 112L50 98Z", fill: "#2C2C40" }] },
    { id: "legs", z: 1, shapes: [{ t: "path", d: "M66 106V126M66 126l-8 4M66 126l9 4M82 104V126M82 126l-8 4M82 126l9 4", stroke: "secondary", sw: 5 }] },
    { id: "body", z: 2, shapes: [{ t: "ellipse", x: 70, y: 78, rx: 40, ry: 31, rot: -22, fill: "#47475F" }, { t: "path", d: "M84 104Q104 94 104 74Q92 92 78 96Z", fill: "#8A8AA3", stroke: "none" }] },
    { id: "wing", z: 3, motion: "swing", pivot: [80, 66], amp: 0.5, shapes: [{ t: "path", d: "M84 62C64 58 38 72 26 98L40 94L42 104L54 96L60 104C76 98 88 84 84 62Z", fill: "#2C2C40" }] },
    { id: "head", z: 4, shapes: [{ t: "circle", x: 98, y: 42, r: 26, fill: "#47475F" }, { t: "path", d: "M86 20q-4 -12 6 -14M96 17q0 -12 10 -11", sw: 4 }] },
    { id: "scarf", z: 5, motion: "sway", pivot: [88, 66], amp: 1.2, shapes: [{ t: "path", d: "M78 58Q94 72 116 62L118 72Q96 84 74 68Z", fill: "primary" }, { t: "path", d: "M80 68L66 88L78 92L88 72Z", fill: "primary" }] },
  ],
  face: { part: "head", eyes: [{ x: 106, y: 36, r: 6.5 }], mouth: { x: 120, y: 45, w: 27, kind: "beak" } },
};

const kite: AssetInput = {
  id: "kite",
  name: "Kite",
  w: 110,
  h: 176,
  parts: [
    { id: "tail", z: 0, motion: "swing", pivot: [55, 108], amp: 0.9, shapes: [{ t: "path", d: "M55 108C40 122 70 136 54 150C44 160 56 168 50 174", sw: 3 }, { t: "path", d: "M55 126l-14 -6v13ZM55 126l14 -6v13Z", fill: "secondary", sw: 2.5 }, { t: "path", d: "M54 150l-14 -6v13ZM54 150l14 -6v13Z", fill: "accent", sw: 2.5 }] },
    { id: "sail", z: 1, motion: "sway", pivot: [55, 60], amp: 1, shapes: [{ t: "path", d: "M55 4L106 56L55 110L4 56Z", fill: "primary" }, { t: "path", d: "M55 4L106 56H4Z", fill: "secondary" }, { t: "path", d: "M55 4V110M4 56Q55 26 106 56", sw: 2.5 }] },
  ],
};

const pole: AssetInput = {
  id: "pole",
  name: "Pole",
  w: 20,
  h: 220,
  parts: [{ id: "stick", z: 0, shapes: [{ t: "rect", x: 5, y: 3, w: 10, h: 214, r: 5, fill: "#B98A4E" }, { t: "path", d: "M6 46h8M6 98h8M6 150h8", sw: 2.5 }] }],
};

const drum: AssetInput = {
  id: "drum",
  name: "Drum",
  w: 96,
  h: 128,
  parts: [
    { id: "barrel", z: 0, shapes: [{ t: "path", d: "M8 16Q48 2 88 16V112Q48 126 8 112Z", fill: "primary" }, { t: "ellipse", x: 48, y: 16, rx: 40, ry: 10, fill: "#7FA5D8" }, { t: "path", d: "M8 46Q48 60 88 46M8 84Q48 98 88 84", sw: 3 }] },
    { id: "label", z: 1, shapes: [{ t: "path", d: "M48 50L68 82H28Z", fill: "secondary" }, { t: "path", d: "M48 61V71M48 76v1", sw: 4 }] },
  ],
};

const spill: AssetInput = {
  id: "spill",
  name: "Spill",
  w: 210,
  h: 52,
  parts: [
    { id: "puddle", z: 0, shapes: [{ t: "path", d: "M14 30C6 14 40 12 58 14C76 2 122 4 140 12C170 8 208 16 200 32C198 46 160 44 140 44C112 54 78 48 62 44C38 48 18 44 14 30Z", fill: "#B9D94A" }, { t: "path", d: "M40 26Q56 20 72 24M116 20Q134 18 148 24", stroke: "#F1FBC2", sw: 4 }] },
    { id: "bubble-a", z: 1, motion: "bob", amp: 0.7, shapes: [{ t: "circle", x: 92, y: 24, r: 7, fill: "#D8F07C", sw: 2.5 }, { t: "circle", x: 168, y: 26, r: 5, fill: "#D8F07C", sw: 2.5 }] },
    { id: "bubble-b", z: 2, motion: "bob", amp: 1, shapes: [{ t: "circle", x: 118, y: 32, r: 5, fill: "#D8F07C", sw: 2.5 }] },
  ],
};

/* Safety equipment: drawn by hand and reviewed. Never generated. */
const gloves: AssetInput = {
  id: "gloves",
  name: "Gloves",
  w: 116,
  h: 92,
  reviewed: true,
  parts: [
    { id: "left", z: 0, shapes: [{ t: "path", d: "M14 88V58C8 50 2 40 6 34C12 30 16 38 20 42V14Q26 6 32 14V10Q38 2 44 10V14Q50 8 54 16V88Z", fill: "secondary" }, { t: "path", d: "M14 72H54M32 16V38M44 16V38", sw: 2.5 }] },
    { id: "right", z: 1, shapes: [{ t: "path", d: "M102 88V58C108 50 114 40 110 34C104 30 100 38 96 42V14Q90 6 84 14V10Q78 2 72 10V14Q66 8 62 16V88Z", fill: "secondary" }, { t: "path", d: "M62 72H102M84 16V38M72 16V38", sw: 2.5 }] },
  ],
};
const goggles: AssetInput = {
  id: "goggles",
  name: "Goggles",
  w: 130,
  h: 66,
  reviewed: true,
  parts: [
    { id: "strap", z: 0, shapes: [{ t: "path", d: "M18 34Q2 34 4 18M112 34Q128 34 126 18", sw: 7 }] },
    { id: "mask", z: 1, shapes: [{ t: "path", d: "M16 20Q16 8 30 8H100Q114 8 114 20V42Q114 56 98 56H82Q72 56 65 46Q58 56 48 56H32Q16 56 16 42Z", fill: "secondary" }, { t: "path", d: "M25 23Q25 17 33 17H97Q105 17 105 23V39Q105 47 96 47H83Q76 47 65 34Q54 47 47 47H34Q25 47 25 39Z", fill: "#CFE8FA", sw: 2.5 }, { t: "path", d: "M36 26L46 38M46 24L54 34", stroke: "#FFFFFF", sw: 3.5 }] },
  ],
};
const kit: AssetInput = {
  id: "kit",
  name: "Absorbent kit",
  w: 128,
  h: 104,
  reviewed: true,
  parts: [
    { id: "pads", z: 0, shapes: [{ t: "rect", x: 24, y: 8, w: 36, h: 34, r: 6, fill: "light" }, { t: "rect", x: 66, y: 2, w: 36, h: 40, r: 6, fill: "light" }, { t: "path", d: "M30 18h24M72 12h24", sw: 2.2 }] },
    { id: "box", z: 1, shapes: [{ t: "rect", x: 6, y: 34, w: 116, h: 66, r: 8, fill: "accent" }, { t: "path", d: "M6 50H122", sw: 3 }, { t: "rect", x: 42, y: 56, w: 44, h: 36, r: 5, fill: "light", sw: 2.5 }, { t: "path", d: "M64 62C56 72 54 76 54 80Q56 88 64 88Q72 88 74 80C74 76 72 72 64 62Z", fill: "primary", sw: 2.5 }] },
  ],
};

const people: Asset[] = [
  buildRig({ id: "meena", name: "Meena", kind: "child", skin: "#B97A4C", hair: "#2B1A22", hairStyle: "braids", top: "accent", bottom: "secondary", outfit: "kurta", arm: "wave" }),
  buildRig({ id: "kavin", name: "Kavin", kind: "child", skin: "#8E5A38", hair: "#1C1720", hairStyle: "short", top: "secondary", bottom: "#33507A", outfit: "shirt", arm: "point" }),
  buildRig({ id: "anu", name: "Anu", kind: "child", skin: "#A86B42", hair: "#2A1B22", hairStyle: "braids", top: "#F7B538", bottom: "accent", outfit: "kurta", arm: "wave" }),
  buildRig({ id: "ravi", name: "Ravi", kind: "adult", skin: "#9A6440", hair: "#1F1A22", hairStyle: "short", top: "primary", bottom: "#35415C", outfit: "vest", arm: "hold", gear: { helmet: "secondary" } }),
  buildRig({ id: "ravi-geared", name: "Ravi", kind: "adult", skin: "#9A6440", hair: "#1F1A22", hairStyle: "short", top: "primary", bottom: "#35415C", outfit: "vest", arm: "hold", gear: { helmet: "secondary", goggles: true, gloves: true } }),
  buildRig({ id: "farida", name: "Farida", kind: "adult", skin: "#C08656", hair: "#5B4B8A", hairStyle: "scarf", top: "#5B8C7B", bottom: "#35415C", outfit: "vest", arm: "point" }),
];

const drawn = [peacock(), cycle, toolbox, elephant, umbrella, tree, crow, kite, pole, drum, spill, gloves, goggles, kit];

export const FIXTURE_ASSETS: Record<string, Asset> = Object.fromEntries(
  [...drawn.map((a) => AssetSchema.parse(a)), ...people].map((a) => [a.id, a]),
);
