import type { ReactElement } from "react";

/** Flat pictures for ideas nobody has made yet. Drawn by hand, thick outlines, one palette each. */
const INK = "#241A2B";
const line = { stroke: INK, strokeWidth: 3.5, strokeLinejoin: "round", strokeLinecap: "round" } as const;
const thin = { ...line, strokeWidth: 2.5 } as const;
const eye = (x: number, y: number, r = 3.6) => <circle cx={x} cy={y} r={r} fill={INK} />;

const GOAT_BUS = (
  <>
    <path d="M0 0h320v180H0z" fill="#BFE3F2" />
    <circle cx="278" cy="38" r="19" fill="#F7C948" />
    <path d="M0 112q58-36 126-14t194-16v98H0Z" fill="#8CC084" {...line} />
    <path d="M0 136h320v44H0z" fill="#D9A066" {...line} />
    <path d="M14 160h28m26 0h28m26 0h28m26 0h28m26 0h28m26 0h28" stroke="#FFF3DF" strokeWidth="5" strokeLinecap="round" />
    <path d="M70 58v-13h30v13m8 0V40h34v18" fill="#8A6B4F" {...line} />
    <path d="M58 58h150q28 0 36 28l8 28q4 18-14 18H58q-14 0-14-14V72q0-14 14-14Z" fill="#E4572E" {...line} />
    <path d="M46 104h203" stroke="#FFF3DF" strokeWidth="7" />
    <path d="M60 70h28v22H60zm38 0h28v22H98zm38 0h28v22h-28z" fill="#FFF3DF" {...thin} />
    <path d="M176 70h32q16 0 22 22h-54Z" fill="#3B5268" {...thin} />
    <path d="M193 54q-10-14-4-24M209 54q10-14 20-14" stroke="#8A6B4F" strokeWidth="6" strokeLinecap="round" />
    <path d="M188 62l-18 2 13 11Zm28 0 18-2-12 12Z" fill="#E8D8C3" {...thin} />
    <path d="M186 64q0-14 16-14t16 14v14q0 14-16 14t-16-14Z" fill="#F8F1E4" {...line} />
    <path d="M196 90q6 16 12 0Z" fill="#D8C7AE" {...thin} />
    {eye(196, 68)}
    {eye(209, 68)}
    <path d="M196 80q6 5 12 0" fill="none" {...thin} />
    <circle cx="90" cy="134" r="17" fill="#2B2A3A" {...line} />
    <circle cx="90" cy="134" r="6" fill="#F7C948" />
    <circle cx="206" cy="134" r="17" fill="#2B2A3A" {...line} />
    <circle cx="206" cy="134" r="6" fill="#F7C948" />
  </>
);
const MOON_BATH = (
  <>
    <path d="M0 0h320v180H0z" fill="#1E2C5C" />
    <path d="M36 34v8m-4-4h8M92 18v6m-3-3h6M252 28v8m-4-4h8M292 66v6m-3-3h6M22 82v6m-3-3h6" stroke="#FBE7A1" strokeWidth="3" strokeLinecap="round" />
    <path d="M0 112q20-13 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0v68H0Z" fill="#2F6FB0" {...line} />
    <circle cx="160" cy="88" r="49" fill="#FBE7A1" {...line} />
    <circle cx="142" cy="60" r="6" fill="#EFD173" />
    <circle cx="186" cy="66" r="8" fill="#EFD173" />
    <path d="M136 90q7-7 14 0m20 0q7-7 14 0M151 102q9 8 18 0" fill="none" {...line} />
    <circle cx="131" cy="101" r="6" fill="#F3A98B" />
    <circle cx="189" cy="101" r="6" fill="#F3A98B" />
    <path d="M118 52q6-30 42-30t42 30q-42-13-84 0Z" fill="#E86A8A" {...line} />
    <path d="M136 33h.1m17 5h.1m16-6h.1m15 9h.1" stroke="#FFF3DF" strokeWidth="6" strokeLinecap="round" />
    <path d="M0 132q20-13 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0v48H0Z" fill="#4A93D1" {...line} />
    <path d="M232 128q-3-20 13-20 6 0 9 5l10 3-9 5q14 0 19-7 5 24-19 24t-23-10Z" fill="#F7C948" {...line} />
    {eye(247, 116, 2.6)}
    <circle cx="98" cy="118" r="7" fill="#D8ECFA" {...thin} />
    <circle cx="82" cy="106" r="4.5" fill="#D8ECFA" {...thin} />
    <circle cx="214" cy="112" r="5.5" fill="#D8ECFA" {...thin} />
    <path d="M0 156q20-11 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0v24H0Z" fill="#6FB2E4" {...line} />
  </>
);
const CAT_SONG = (
  <>
    <path d="M0 0h320v180H0z" fill="#FBE0C3" />
    <path d="M0 96q70-26 150-10t170-8v102H0Z" fill="#F0B98A" {...line} />
    <path d="M0 122q30-10 60 0t60 0 60 0 60 0 60 0 60 0v58H0Z" fill="#3FA7A0" {...line} />
    <path d="M66 118q-24-22-14-46 6-12 14-4" fill="none" stroke="#E0813A" strokeWidth="11" strokeLinecap="round" />
    <path d="M62 128q-8-46 36-46t38 46Z" fill="#F29B4B" {...line} />
    <path d="M76 58 72 30l20 12h16l20-12-4 28q0 26-24 26T76 58Z" fill="#F29B4B" {...line} />
    <path d="M88 52q4-5 9 0m8 0q4-5 9 0" fill="none" {...line} />
    <path d="M94 62q7-5 14 0 0 13-7 13t-7-13Z" fill="#7A2E3E" {...thin} />
    <path d="M70 60H56m14 7-13 4m75-11h14m-14 7 13 4" fill="none" {...thin} />
    <path d="M44 128q50-14 112 0l-8 14H56Z" fill="#8A6B4F" {...line} />
    <path d="M164 62V38l20-5v23" fill="none" {...line} />
    <circle cx="159" cy="63" r="6" fill={INK} />
    <circle cx="179" cy="57" r="6" fill={INK} />
    <path d="M214 74V54" {...line} />
    <circle cx="209" cy="75" r="6" fill={INK} />
    <path d="M190 140q2-32 24-32t24 32Z" fill="#E86A8A" {...line} />
    <path d="M250 146q2-26 20-26t20 26Z" fill="#F7C948" {...line} />
    {eye(207, 124)}
    {eye(221, 124)}
    {eye(264, 133, 3)}
    {eye(276, 133, 3)}
    <circle cx="214" cy="133" r="3.4" fill="#7A2E3E" />
    <circle cx="270" cy="140" r="2.8" fill="#7A2E3E" />
    <path d="M0 146q30-10 60 0t60 0 60 0 60 0 60 0 60 0v34H0Z" fill="#63C2B9" {...line} />
  </>
);
const MANGO_TREE = (
  <>
    <path d="M0 0h320v180H0z" fill="#CFE9F5" />
    <path d="M0 132q90-20 170-6t150-4v58H0Z" fill="#E0A868" {...line} />
    <path d="M140 160q10-30 4-66h34q-6 36 6 66Z" fill="#9A6440" {...line} />
    <path d="M96 100c-34 0-40-36-14-46-2-32 38-46 58-26 18-22 62-14 62 16 32 0 36 42 6 50-6 20-38 22-50 8-16 14-52 14-62-2Z" fill="#4F9D5D" {...line} />
    <path d="M104 100v8m112-14v10m-54 0v4" {...thin} />
    <path d="M94 110q0-10 11-9 10 2 8 14-3 11-12 9-8-3-7-14Zm112-6q0-10 11-9 10 2 8 14-3 11-12 9-8-3-7-14Z" fill="#F6A623" {...line} />
    <path d="M116 58q0-10 11-9 10 2 8 14-3 11-12 9-8-3-7-14Zm70-8q0-10 11-9 10 2 8 14-3 11-12 9-8-3-7-14Z" fill="#F6A623" {...line} />
    <path d="M146 116q5-6 10 0m10 0q5-6 10 0" fill="none" {...line} />
    <path d="M149 126h24q-2 15-12 15t-12-15Z" fill="#7A2E3E" {...line} />
    <path d="M238 62l16-10m-12 24h20m-22 12 15 9M78 70 62 60m12 26H54" {...line} stroke="#E4572E" />
    <path d="M40 150q8-10 16 0v14H40Zm224-4q9-11 18 0v16h-18Z" fill="#E86A8A" {...line} />
    {eye(45, 154, 2.4)}
    {eye(52, 154, 2.4)}
    {eye(270, 151, 2.4)}
    {eye(277, 151, 2.4)}
  </>
);
const SHY_TRAIN = (
  <>
    <path d="M0 0h320v180H0z" fill="#F3D9E6" />
    <path d="M122 142 214 26q8-10 16 0l94 116Z" fill="#7A5BA8" {...line} />
    <path d="m190 57 24-31q8-10 16 0l26 32-16 12-14-10-14 12-10-12Z" fill="#FFF8EA" {...line} />
    <path d="m196 88 18 6m32-6-18 6M206 118q16-10 32 0" fill="none" {...line} />
    {eye(208, 100, 4.4)}
    {eye(236, 100, 4.4)}
    <path d="M0 142h320v38H0z" fill="#9CC98B" {...line} />
    <path d="M0 152h320M14 146v14m26-14v14m26-14v14m26-14v14m26-14v14m26-14v14m26-14v14m26-14v14m26-14v14m26-14v14m26-14v14m26-14v14" fill="none" {...thin} />
    <path d="M20 88h44v44H20z" fill="#F7B538" {...line} />
    <path d="M30 98h24v14H30z" fill="#FFF8EA" {...thin} />
    <path d="M64 104h44q20 0 20 28H64Z" fill="#D9456F" {...line} />
    <path d="M88 104V86h14v18" fill="#3B5268" {...line} />
    <path d="M14 84h56" {...line} strokeWidth="6" />
    <circle cx="96" cy="72" r="8" fill="#FFF8EA" {...thin} />
    <circle cx="82" cy="56" r="11" fill="#FFF8EA" {...thin} />
    <circle cx="106" cy="116" r="6" fill="#FFF8EA" {...thin} />
    <circle cx="120" cy="116" r="6" fill="#FFF8EA" {...thin} />
    {eye(108, 116, 2.4)}
    {eye(122, 116, 2.4)}
    <path d="M109 127q5-4 9 0m-17-23 7 2m17 0 6-3" fill="none" {...thin} />
    <circle cx="36" cy="136" r="10" fill="#2B2A3A" {...line} />
    <circle cx="76" cy="136" r="10" fill="#2B2A3A" {...line} />
    <circle cx="106" cy="136" r="10" fill="#2B2A3A" {...line} />
  </>
);

export type IdeaId = "goat" | "moon" | "cat" | "mango" | "train";
const ART: Record<IdeaId, ReactElement> = { goat: GOAT_BUS, moon: MOON_BATH, cat: CAT_SONG, mango: MANGO_TREE, train: SHY_TRAIN };

export function IdeaArt({ id, className }: { id: IdeaId; className?: string }) {
  return (
    <svg viewBox="0 0 320 180" fill="none" aria-hidden preserveAspectRatio="xMidYMid slice" className={className}>
      {ART[id]}
    </svg>
  );
}
