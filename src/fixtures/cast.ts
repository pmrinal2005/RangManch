/**
 * Which voice reads each showcase line: N narrator, M man, W woman.
 * Shared by scripts/record-showcases.mjs (which records the files) and by the
 * server, so a line that was never recorded is still spoken by the same voice.
 */
export type Role = "N" | "M" | "W";

export const CAST: Record<string, Record<Role, string>> = {
  peacock: { N: "s1a s2a unsafe1a", M: "s1b s3a q re safe1a unsafe2a", W: "s2b s3b safe2a unsafe1b" },
  elephant: { N: "s1a s2a unsafe1a", M: "s1b s3a q re safe2a unsafe2a", W: "s2b s3b safe1a unsafe1b" },
  kite: { N: "s1a s2a unsafe1a", W: "s2b s3a safe1a unsafe1b", M: "s1b s3b q re safe2a unsafe2a" },
  spill: { N: "s1a unsafe1b", M: "s1b s2b s3b safe1a unsafe2a", W: "s2a s3a q re safe2a unsafe1a" },
};

/** The role that reads `lineId` in `story`, or null when the line is not in the cast. */
export function roleOf(story: string, lineId: string): Role | null {
  const cast = CAST[story];
  if (!cast) return null;
  for (const role of ["N", "M", "W"] as const) if (cast[role].split(" ").includes(lineId)) return role;
  return null;
}
