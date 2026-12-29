/**
 * Hand-drawn backup cast, written in the drawing model's own JSON format
 * (100 x 100, facing right, feet on y = 96), so it passes through the same
 * validator as a generated drawing. The lion, monkey and crow also serve as
 * the model's contrasting body-plan examples.
 *
 * No imports on purpose (the bake-off loads this file directly).
 */

type Fill = "primary" | "secondary" | "accent" | "ink" | "light" | "none";
type S =
  | { type: "path"; d: string; fill: Fill }
  | { type: "ellipse"; cx: number; cy: number; rx: number; ry: number; fill: Fill }
  | { type: "polygon"; points: number[][]; fill: Fill };
interface P {
  name: string;
  z: number;
  pivot: [number, number];
  motion: "idle" | "sway" | "bob";
  shapes: S[];
}
export interface RawDrawing {
  viewBox: number[];
  parts: P[];
  face: { eyes: { x: number; y: number; r: number }[]; mouth: { x: number; y: number; w: number; kind: "mouth" | "beak" } };
  anchors: { ground: number[]; hand: number[]; mouth: number[] };
}

const e = (cx: number, cy: number, rx: number, ry: number, fill: Fill): S => ({ type: "ellipse", cx, cy, rx, ry, fill });
const d = (path: string, fill: Fill): S => ({ type: "path", d: path, fill });
const tri = (fill: Fill, ...points: number[][]): S => ({ type: "polygon", points, fill });
const part = (name: string, z: number, shapes: S[], pivot: [number, number] = [50, 90], motion: P["motion"] = "idle"): P => ({ name, z, pivot, motion, shapes });
const drawing = (parts: P[], eyes: [number, number, number][], mouth: [number, number, number], kind: "mouth" | "beak" = "mouth"): RawDrawing => ({
  viewBox: [0, 0, 100, 100],
  parts,
  face: { eyes: eyes.map(([x, y, r]) => ({ x, y, r })), mouth: { x: mouth[0], y: mouth[1], w: mouth[2], kind } },
  anchors: { ground: [50, 96], hand: [76, 70], mouth: [mouth[0], mouth[1]] },
});

/** A mane: a ring of pointed tufts round the head. */
function mane(cx: number, cy: number, inner: number, outer: number, points: number): S {
  const ring = Array.from({ length: points * 2 }, (_, i) => {
    const a = (i * Math.PI) / points;
    const r = i % 2 ? inner : outer;
    return [Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r)];
  });
  return { type: "polygon", points: ring, fill: "secondary" };
}
const leg = (x: number, top: number, w: number, fill: Fill): S => d(`M${x} ${top} L${x + w} ${top} L${x + w} 92 Q${x + w + 3} 96 ${x + w - 1} 96 L${x} 96 Z`, fill);

export const BACKUP_CAST: Record<string, RawDrawing> = {
  lion: drawing(
    [
      part("tail", 0, [d("M18 64 C4 62 4 46 9 36 L13 38 C9 48 10 57 21 58 Z", "primary"), e(10, 33, 5, 7, "accent")], [20, 62], "sway"),
      part("far legs", 1, [leg(24, 70, 7, "secondary"), leg(54, 70, 7, "secondary")]),
      part("body", 2, [d("M14 66 C14 50 30 50 46 53 C62 50 72 58 70 72 C68 82 56 80 42 79 C24 82 14 78 14 66 Z", "primary")]),
      part("legs", 3, [leg(15, 68, 10, "primary"), leg(60, 68, 10, "primary")]),
      part("mane", 4, [mane(68, 42, 25, 31, 12)], [68, 42]),
      part("head", 5, [e(56, 25, 6, 6, "primary"), e(82, 27, 6, 6, "primary"), e(69, 45, 18, 19, "primary"), e(72, 54, 11, 8, "light"), tri("accent", [68, 49], [76, 49], [72, 54])], [68, 45]),
    ],
    [[62, 40, 2.8], [77, 40, 2.8]],
    [72, 58, 9],
  ),
  monkey: drawing(
    [
      part("tail", 0, [d("M38 82 C14 90 6 66 16 46 C22 32 18 18 8 20 C0 24 6 36 13 31 L15 35 C4 44 -0 26 7 18 C18 8 30 22 23 46 C14 68 22 80 38 74 Z", "primary")], [36, 80], "sway"),
      part("legs", 1, [d("M42 74 C28 74 28 88 40 90 L38 96 L52 96 L48 84 Z", "secondary"), d("M58 74 C72 74 72 88 60 90 L62 96 L48 96 L52 84 Z", "secondary")]),
      part("body", 2, [d("M40 52 C46 46 56 46 61 52 C66 66 66 82 50 85 C36 83 36 68 40 52 Z", "primary"), e(52, 70, 8, 11, "light")]),
      part("arms", 3, [d("M43 55 C30 62 28 78 33 90 L39 89 C36 78 39 68 49 62 Z", "primary"), d("M58 55 C72 58 76 68 86 62 L89 67 C78 78 66 70 55 64 Z", "primary"), e(36, 91, 5, 4, "light"), e(88, 63, 4, 4, "light")]),
      part("head", 4, [e(33, 33, 10, 11, "primary"), e(33, 33, 6, 7, "light"), e(77, 33, 10, 11, "primary"), e(77, 33, 6, 7, "light"), e(55, 31, 20, 20, "primary"), d("M55 24 C48 14 34 24 41 35 C39 47 50 52 55 52 C62 52 73 47 70 35 C77 24 62 14 55 24 Z", "light"), tri("primary", [51, 13], [57, 4], [61, 13]), e(55, 38, 2, 1.5, "ink")], [55, 34]),
    ],
    [[49, 31, 2.8], [62, 31, 2.8]],
    [55, 44, 9],
  ),
  elephant: drawing(
    [
      part("tail", 0, [d("M13 52 C4 56 3 68 6 74 L9 73 C8 66 9 61 15 59 Z", "secondary"), e(7, 77, 3, 5, "secondary")], [13, 54], "sway"),
      part("far legs", 1, [leg(24, 68, 11, "secondary"), leg(54, 68, 11, "secondary")]),
      part("body", 2, [d("M10 58 C10 28 34 20 50 24 C70 26 76 44 72 68 C66 82 50 78 40 78 C20 80 10 74 10 58 Z", "primary")]),
      part("legs", 3, [leg(13, 66, 13, "primary"), leg(43, 68, 13, "primary")]),
      part("head", 4, [e(68, 38, 18, 21, "primary"), d("M76 44 C90 48 88 64 87 74 C86 84 91 86 96 81 L99 86 C92 96 79 92 78 80 C78 70 80 62 68 56 Z", "primary")], [68, 44]),
      part("ear", 5, [d("M58 20 C34 14 30 58 56 62 C68 58 68 26 58 20 Z", "secondary"), d("M56 27 C42 24 40 50 55 55 C62 50 63 32 56 27 Z", "accent")], [62, 34], "sway"),
      part("tusk", 6, [d("M77 54 C84 58 90 60 95 56 C93 65 82 66 74 60 Z", "light")], [76, 56]),
    ],
    [[75, 33, 2.6]],
    [73, 58, 8],
  ),
  tiger: drawing(
    [
      part("tail", 0, [d("M17 62 C2 58 3 34 17 24 C22 22 24 28 20 31 C12 38 11 52 22 55 Z", "primary"), d("M5 42 L12 44 M9 32 L15 37", "none"), e(18, 27, 4, 4, "secondary")], [19, 60], "sway"),
      part("far legs", 1, [leg(26, 70, 7, "secondary"), leg(58, 70, 7, "secondary")]),
      part("body", 2, [d("M13 66 C13 52 28 50 46 54 C64 50 76 56 74 70 C70 82 56 79 42 78 C24 82 13 77 13 66 Z", "primary"), e(44, 73, 18, 5, "light"), tri("secondary", [24, 53], [31, 53], [27, 68]), tri("secondary", [36, 54], [43, 54], [39, 70]), tri("secondary", [49, 54], [56, 53], [52, 68])]),
      part("legs", 3, [leg(16, 68, 10, "primary"), leg(64, 68, 10, "primary"), d("M16 80 L23 81 M19 87 L26 87 M66 81 L74 80 M64 88 L70 88", "none")]),
      part("head", 4, [e(58, 25, 8, 8, "primary"), e(58, 25, 3.5, 3.5, "secondary"), e(86, 25, 8, 8, "primary"), e(86, 25, 3.5, 3.5, "secondary"), e(72, 43, 21, 20, "primary"), e(63, 52, 9, 8, "light"), e(81, 52, 9, 8, "light"), tri("secondary", [68, 23], [76, 23], [72, 34]), tri("secondary", [51, 38], [60, 42], [51, 45]), tri("secondary", [93, 38], [84, 42], [93, 45]), tri("accent", [68, 47], [76, 47], [72, 51])], [72, 45]),
    ],
    [[64, 39, 2.8], [81, 39, 2.8]],
    [72, 56, 9],
  ),
  dog: drawing(
    [
      part("tail", 0, [d("M20 62 C10 56 8 42 12 34 L18 36 C16 46 20 52 28 56 Z", "primary")], [22, 60], "sway"),
      part("far legs", 1, [leg(30, 70, 6, "secondary"), leg(60, 70, 6, "secondary")]),
      part("body", 2, [d("M18 66 C18 54 32 54 46 56 C60 52 72 56 70 70 C66 80 54 76 42 76 C28 80 18 76 18 66 Z", "primary"), e(36, 62, 9, 7, "secondary")]),
      part("legs", 3, [leg(20, 70, 8, "primary"), leg(62, 68, 8, "primary")]),
      part("collar", 4, [d("M58 52 L72 62 L68 68 L55 58 Z", "accent"), e(65, 68, 3, 3, "light")]),
      part("head", 5, [e(70, 38, 17, 17, "primary"), d("M74 38 C90 36 98 42 96 50 C92 58 80 56 72 52 Z", "light")], [68, 46]),
      part("ears", 6, [d("M60 24 C46 22 44 48 52 56 C60 58 62 40 66 30 Z", "secondary"), d("M79 24 C88 24 90 34 88 40 C83 40 80 32 76 27 Z", "secondary")], [66, 28], "sway"),
      part("nose", 7, [e(95, 43, 4, 3.5, "ink")], [95, 43]),
    ],
    [[69, 36, 2.8], [80, 35, 2.6]],
    [83, 51, 9],
  ),
  rabbit: drawing(
    [
      part("tail", 0, [e(20, 76, 9, 9, "light")], [24, 76], "sway"),
      part("body", 1, [d("M22 78 C20 56 40 50 54 58 C66 66 68 86 58 94 L30 94 C24 90 22 84 22 78 Z", "primary"), e(52, 76, 8, 12, "light")]),
      part("feet", 2, [e(38, 91, 15, 5, "primary"), e(66, 91, 9, 5, "primary"), e(63, 78, 5, 10, "primary")]),
      part("ears", 3, [d("M50 40 C38 24 36 4 45 3 C55 4 58 24 60 38 Z", "primary"), d("M50 34 C44 22 42 11 46 10 C51 12 53 24 55 34 Z", "accent"), d("M64 38 C62 20 68 2 76 5 C84 10 78 28 72 42 Z", "primary"), d("M68 33 C68 22 71 11 75 12 C78 16 74 27 71 35 Z", "accent")], [62, 40], "sway"),
      part("head", 4, [e(63, 52, 18, 17, "primary"), e(68, 59, 10, 7, "light"), e(71, 54, 3, 2.4, "accent"), d("M76 58 L90 55 M76 61 L89 64 M58 59 L46 56", "none")], [62, 58]),
    ],
    [[58, 49, 3], [72, 48, 3]],
    [69, 62, 7],
  ),
  crow: drawing(
    [
      part("tail", 0, [tri("primary", [32, 62], [4, 80], [8, 86], [16, 82], [18, 90], [42, 74])], [34, 68], "sway"),
      part("legs", 1, [d("M46 80 L44 96 M44 96 L38 96 M44 96 L52 96 M58 80 L60 96 M60 96 L54 96 M60 96 L68 96", "none")]),
      part("body", 2, [d("M28 64 C30 46 48 40 62 44 C76 52 76 74 60 82 C44 88 28 80 28 64 Z", "primary")]),
      part("wing", 3, [d("M34 58 C46 50 62 56 66 66 C54 70 46 80 24 80 C28 72 28 64 34 58 Z", "secondary"), d("M38 68 L58 66 M34 74 L50 72", "none")], [60, 60], "sway"),
      part("head", 4, [e(65, 36, 17, 17, "primary"), tri("primary", [56, 22], [50, 12], [66, 19])], [62, 46]),
    ],
    [[68, 33, 3.6]],
    [79, 40, 19],
    "beak",
  ),
};
