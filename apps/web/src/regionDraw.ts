/** Cycle across continent buckets before reusing one, without fixing the order of regions. */
import { seededRandom, seededShuffle } from "./seededRandom";

export function regionDraw(
  regions: readonly (readonly string[])[],
  rounds: number,
  seed: number,
): string[] {
  const random = seededRandom(seed ^ 0x1c809571);
  const nextSeed = (): number => Math.floor(random() * 0x1_0000_0000);
  const groups = regions
    .filter((ids) => ids.length)
    .map((ids) => ({
      ids: seededShuffle(ids, nextSeed()),
      cursor: 0,
    }));
  const targets: string[] = [];
  let last: (typeof groups)[number] | undefined;
  while (groups.length > 0 && targets.length < rounds) {
    const order = seededShuffle(groups, nextSeed());
    if (order.length > 1 && order[0] === last) {
      const first = order.shift();
      if (first) order.push(first);
    }
    for (const pool of order) {
      const chosen = pool.ids[pool.cursor % pool.ids.length];
      if (chosen === undefined) continue;
      targets.push(chosen);
      pool.cursor++;
      last = pool;
      if (targets.length === rounds) break;
    }
  }
  return targets;
}
