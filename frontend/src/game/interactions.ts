export type InteractionKind = "door" | "vehicle" | "trunk" | "npc";
export type InteractionCandidate = {
  kind: InteractionKind;
  label: string;
  x: number;
  z: number;
  range: number;
  priority: number;
};

/** Select one clear action prompt; nearby targets never compete for the same button. */
export function selectInteraction(x: number, z: number, candidates: InteractionCandidate[]) {
  let best: InteractionCandidate | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const item of candidates) {
    const d = Math.hypot(item.x - x, item.z - z);
    if (d > item.range) continue;
    const score = item.priority + d / item.range;
    if (score < bestScore) {
      best = item;
      bestScore = score;
    }
  }
  return best;
}
