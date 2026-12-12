/** Constant-space four-in/four-out layout over stable, authenticated roster slot indices. */
const radix = 4;
const maxSlots = 10_000_000;

export interface MeshNeighbors {
  readonly upstream: readonly number[];
  readonly downstream: readonly number[];
  readonly connections: readonly number[];
}

function validate(size: number, slot: number): void {
  if (!Number.isSafeInteger(size) || size < 1 || size > maxSlots)
    throw new RangeError("Invalid mesh size");
  if (!Number.isSafeInteger(slot) || slot < 0 || slot >= size)
    throw new RangeError("Invalid roster slot");
}

/** Directed roles are logical; one bidirectional channel serves both roles if they overlap. */
export function fourWayNeighbors(size: number, slot: number): MeshNeighbors {
  validate(size, slot);
  const up = new Set<number>();
  const down = new Set<number>();
  for (let k = 0; k < radix; k++) {
    const next = (radix * slot + k) % size;
    const from = Math.floor((slot + k * size) / radix);
    if (next !== slot) down.add(next);
    if (from !== slot) up.add(from);
  }
  return { upstream: [...up], downstream: [...down], connections: [...new Set([...up, ...down])] };
}

/** A shortest path in an intact layout. The returned hops omit the starting slot. */
export function intactFourWayRoute(size: number, source: number, target: number): number[] {
  validate(size, source);
  validate(size, target);
  let width = 1;
  let shift = source;
  let hops = 0;
  let offset = (target - source + size) % size;
  while (offset >= width) {
    width *= radix;
    shift = (radix * shift) % size;
    offset = (target - shift + size) % size;
    hops++;
  }
  const route: number[] = [];
  let at = source;
  for (let i = hops - 1; i >= 0; i--) {
    const digit = Math.floor(offset / radix ** i) % radix;
    at = (radix * at + digit) % size;
    route.push(at);
  }
  return route;
}
