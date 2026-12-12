/** Prefer shortcuts without opening new peer connections or forwarding an audio frame twice. */
import { fourWayNeighbors } from "./layout";
import { boundedVoiceTree } from "./voiceTree";

export interface VoiceRouting {
  readonly tree: readonly (readonly number[])[];
  readonly links: readonly (readonly number[])[];
  readonly shortcuts: readonly (readonly number[])[];
  readonly parents: readonly (readonly number[])[];
}

export function chooseVoiceRoutes(
  roomSize: number,
  /** Voice participants' slots in the full, ordered score roster. */
  voiceSlots: readonly number[],
  options: {
    maxRelay: number;
    maxDirect: number;
    directCallMax: number;
    eligible?: (a: number, b: number) => boolean;
  },
): VoiceRouting {
  const { maxRelay, maxDirect, directCallMax, eligible } = options;
  validateRouting(maxRelay, maxDirect, directCallMax);
  const index = new Map(voiceSlots.map((slot, i) => [slot, i] as const));
  const mesh = voiceSlots.map((slot) => eligibleNeighbors(roomSize, slot, index, eligible));
  const tree = boundedVoiceTree(mesh, maxRelay);
  if (mesh.length > directCallMax || maxDirect === 0)
    return { tree, links: tree, shortcuts: [], parents: [] };

  const links = tree.map((slots) => new Set(slots));
  const shortcuts: number[][] = [];
  const parents: number[][] = [];
  for (const [source, available] of mesh.entries()) {
    const rooted = rootTree(tree, source);
    const existing = tree[source] ?? [];
    const spare = Math.max(0, maxDirect - existing.length);
    const direct = available.filter((peer) => rooted[peer] !== source).slice(0, spare);
    for (const peer of direct) {
      rooted[peer] = source;
      links[source]?.add(peer);
      links[peer]?.add(source);
    }
    shortcuts.push(direct);
    parents.push(rooted);
  }
  return { tree, links: links.map((slots) => [...slots]), parents, shortcuts };
}

function validateRouting(relay: number, direct: number, cutoff: number): void {
  if (!integerBetween(relay, 1, 8)) throw new RangeError("Voice relay fanout must be 1–8");
  if (!integerBetween(direct, 0, 8) || (direct && direct < relay))
    throw new RangeError("Direct voice fanout must be 0 (disabled) or between relay fanout and 8");
  if (!integerBetween(cutoff, 0, 1024))
    throw new RangeError("Direct-first call size must be 0–1024");
}

function integerBetween(n: number, low: number, high: number): boolean {
  return Number.isSafeInteger(n) && low <= n && n <= high;
}

function eligibleNeighbors(
  size: number,
  from: number,
  index: ReadonlyMap<number, number>,
  eligible?: (a: number, b: number) => boolean,
): number[] {
  const allowed: number[] = [];
  for (const to of fourWayNeighbors(size, from).connections) {
    const peer = index.get(to);
    if (peer !== undefined && (!eligible || eligible(Math.min(from, to), Math.max(from, to))))
      allowed.push(peer);
  }
  return allowed;
}

function rootTree(tree: readonly (readonly number[])[], root: number): number[] {
  const parent = tree.map(() => -2);
  parent[root] = -1;
  const queue = [root];
  for (const node of queue)
    for (const child of tree[node] ?? []) {
      if (parent[child] !== -2) continue;
      parent[child] = node;
      queue.push(child);
    }
  return parent;
}

export function voiceTargets(routes: VoiceRouting, source: number, self: number, from: number) {
  const parent = routes.parents[source];
  const adjacent = routes.tree[self] ?? [];
  if (!parent) return adjacent.filter((peer) => peer !== from);
  if (parent[self] !== from) return [];
  const children = adjacent.filter((peer) => parent[peer] === self);
  return source === self ? [...children, ...(routes.shortcuts[source] ?? [])] : children;
}
