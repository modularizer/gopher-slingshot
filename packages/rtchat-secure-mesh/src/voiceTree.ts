/** Select one bounded-degree voice tree using only the existing RTChat mesh links. */
import { fourWayNeighbors } from "./layout";

export function voiceTree(size: number, cap = 3, eligible?: (a: number, b: number) => boolean) {
  if (!Number.isSafeInteger(size) || size < 1 || size > 1024)
    throw new RangeError("Voice requires 1–1024 pinned seats");
  if (!Number.isSafeInteger(cap) || cap < 1 || cap > 8)
    throw new RangeError("Voice fanout must be an integer between 1 and 8");
  return boundedVoiceTree(existingLinks(size, eligible), cap);
}

function existingLinks(size: number, eligible?: (a: number, b: number) => boolean): number[][] {
  return Array.from({ length: size }, (_, i) =>
    fourWayNeighbors(size, i).connections.filter(
      (j) => !eligible || eligible(Math.min(i, j), Math.max(i, j)),
    ),
  );
}
export function boundedVoiceTree(mesh: number[][], cap: number): number[][] {
  const size = mesh.length;
  let best: number[][] | undefined;
  let shallowest = Infinity;
  for (let root = 0; root < Math.min(size, 16); root++) {
    const candidate = grow(mesh, root, cap);
    if (!candidate || candidate.height >= shallowest) continue;
    best = candidate.links;
    shallowest = candidate.height;
  }
  if (!best) throw new RangeError("No connected voice tree found within the configured fanout");
  return best;
}

function grow(mesh: readonly number[][], root: number, cap: number) {
  const links: number[][] = mesh.map(() => []);
  const queue = [root];
  const depth = new Map([[root, 0]]);
  const degree = (i: number) => mesh[i]?.length ?? 0;
  for (const i of queue) {
    const from = links[i];
    if (!from) continue;
    const choices = [...(mesh[i] ?? [])].sort((a, b) => degree(a) - degree(b) || a - b);
    for (const j of choices) {
      if (from.length >= cap) break;
      const to = links[j];
      if (!to || depth.has(j)) continue;
      from.push(j);
      to.push(i);
      queue.push(j);
      depth.set(j, (depth.get(i) ?? 0) + 1);
    }
  }
  if (queue.length !== mesh.length) return;
  return { links, height: Math.max(...depth.values()) };
}
