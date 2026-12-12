/** Bounded symmetric neighbor selection for experimental peer-to-peer rooms. */
export const meshDegree = 6;
export const meshDiscoveryLimit = 128;

export function isScoreMeshRoom(code: string): boolean {
  return /^MESH-[A-Z0-9][A-Z0-9-]*$/u.test(code);
}

export function skipMeshVoice(code: string, solo: boolean | undefined): boolean {
  return solo === true || isScoreMeshRoom(code);
}

function rank(id: string, salt: number): number {
  let hash = (Number.parseInt(id.slice(0, 8), 16) ^ (salt * 0x9e3779b1)) >>> 0;
  hash ^= Number.parseInt(id.slice(8), 16) << 8;
  hash = Math.imul(hash ^ (hash >>> 16), 0x21f0aaad);
  hash = Math.imul(hash ^ (hash >>> 15), 0x735a2d97);
  return (hash ^ (hash >>> 15)) >>> 0;
}

/** Three independent ring orders, two neighbors per ring. Any intact ring spans the room. */
export function meshNeighbors(
  self: string,
  members: Iterable<string>,
  rings: 1 | 2 | 3 = 3,
): Set<string> {
  const degree = rings * 2;
  const ids = [...new Set([self, ...members])];
  if (ids.length <= degree + 1) return new Set(ids.filter((id) => id !== self));
  const neighbors = new Set<string>();
  for (let salt = 1; salt <= rings; salt++) {
    const order = ids
      .map((id) => ({ id, rank: rank(id, salt) }))
      .sort((a, b) => a.rank - b.rank || a.id.localeCompare(b.id))
      .map(({ id }) => id);
    const i = order.indexOf(self);
    const left = order[(i + order.length - 1) % order.length];
    const right = order[(i + 1) % order.length];
    if (left) neighbors.add(left);
    if (right) neighbors.add(right);
  }
  return neighbors;
}
