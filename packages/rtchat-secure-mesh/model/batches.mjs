/** Deterministic simulation of directed batches with two independent, selected witness paths. */
import { defaultBatchItems, encodeProof, meshLimits, meshPrefix } from "../src/wire.ts";

function graph(n) {
  const edges = Array.from({ length: n }, () => new Set());
  const outbound = Array.from({ length: n }, () => new Set());
  let seed = 0x7af193de;
  for (let ring = 0; ring < 3; ring++) {
    const order = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      const j = (seed >>> 0) % (i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    for (let i = 0; i < n; i++) {
      const a = order[i];
      const b = order[(i + 1) % n];
      outbound[a].add(b);
      edges[a].add(b);
      edges[b].add(a);
    }
  }
  return {
    edges: edges.map((x) => [...x]),
    outbound: outbound.map((x, i) => [...new Set([...x, ...edges[i]])]),
  };
}

function branch(edges, origin, first) {
  const previous = new Int32Array(edges.length).fill(-2);
  const depth = new Uint8Array(edges.length);
  const queue = [first];
  previous[first] = origin;
  depth[first] = 1;
  for (const at of queue) {
    if (depth[at] >= meshLimits.routeHops) continue;
    for (const peer of edges[at]) {
      if (peer === origin || previous[peer] !== -2) continue;
      depth[peer] = depth[at] + 1;
      previous[peer] = at;
      queue.push(peer);
    }
  }
  return { previous, depth };
}

function relays(branch, origin, target) {
  const path = [];
  for (let at = branch.previous[target]; at !== origin; at = branch.previous[at]) path.unshift(at);
  return path;
}

function choosePair(branches, origin, target) {
  const paths = branches
    .filter(({ depth }) => depth[target] > 1)
    .map((tree) => relays(tree, origin, target))
    .sort((a, b) => a.length - b.length);
  let pair;
  for (let a = 0; a < paths.length; a++) {
    for (let b = a + 1; b < paths.length; b++) {
      if (pair && paths[a].length + paths[b].length >= pair[0].length + pair[1].length) break;
      if (paths[a].every((id) => !paths[b].includes(id))) pair = [paths[a], paths[b]];
    }
  }
  return pair;
}

function loadOrigin(edges, origin, put) {
  const branches = edges[origin].map((first) => branch(edges, origin, first));
  // Forward an identical signed prefix only once; independent proofs are distinct records.
  const seen = new Set();
  function send(path, target) {
    let prefix = "" + origin;
    let from = origin;
    let hop = 0;
    for (const to of [...path, target]) {
      prefix += ":" + to;
      if (!seen.has(prefix)) {
        seen.add(prefix);
        put(from, to, hop);
      }
      from = to;
      hop++;
    }
  }
  let complete = 0;
  for (let target = 0; target < edges.length; target++) {
    if (target === origin) continue;
    if (edges[origin].includes(target)) {
      send([], target);
      complete++;
      continue;
    }
    const pair = choosePair(branches, origin, target);
    if (!pair) continue;
    for (const path of pair) send(path, target);
    complete++;
  }
  return { complete, proofs: seen.size };
}

function stagedOrigin(edges, outbound, origin, put, width) {
  const view = new Map();
  const queue = [];
  for (const peer of edges[origin]) {
    put(origin, peer, 0);
    queue.push([origin, peer]);
  }
  let complete = 0;
  for (const path of queue) {
    const at = path.at(-1);
    const relays = path.slice(1, -1);
    let state = view.get(at);
    if (!state) {
      state = { have: [], complete: false };
      view.set(at, state);
    }
    if (state.have.some((prior) => prior.every((seat) => relays.includes(seat)))) continue;
    const earns =
      relays.length === 0 ||
      state.have.some((prior) => prior.every((seat) => !relays.includes(seat)));
    state.have = state.have.filter((prior) => !relays.every((seat) => prior.includes(seat)));
    if (state.have.length >= meshLimits.proofsPerEvent && !earns) continue;
    if (state.have.length >= meshLimits.proofsPerEvent) state.have.shift();
    state.have.push(relays);
    if (!state.complete && earns) {
      state.complete = true;
      complete++;
    }
    if (path.length - 1 >= meshLimits.routeHops) continue;
    for (const peer of outbound[at].slice(0, width)) {
      if (path.includes(peer)) continue;
      put(at, peer, path.length - 1);
      queue.push([...path, peer]);
    }
  }
  return { complete, proofs: queue.length };
}

const score = {
  author: "000000",
  sequence: 1,
  payload: "x".repeat(50),
  signature: "a".repeat(85) + "A",
};
const capacities = Array.from({ length: meshLimits.routeHops }, (_, hop) => {
  const proof = encodeProof(
    score,
    Array.from({ length: hop + 1 }, () => ({ to: "000000", signature: score.signature })),
  );
  const recordBytes = new TextEncoder().encode(JSON.stringify(proof)).length;
  return Math.min(
    defaultBatchItems,
    Math.floor((meshLimits.batchBytes - meshPrefix.length - 1) / (recordBytes + 1)),
  );
});

function model(n, sample, width) {
  const { edges, outbound } = graph(n);
  const byBatch = new Map();
  const samples = Math.min(n, sample);
  const multiplier = n / samples;
  let confirmed = 0;
  let records = 0;
  for (let i = 0; i < samples; i++) {
    const origin = Math.floor((i * n) / samples);
    function put(from, to, hop) {
      const key = (from * n + to) * meshLimits.routeHops + hop;
      byBatch.set(key, (byBatch.get(key) ?? 0) + 1);
    }
    const result =
      width === 0
        ? loadOrigin(edges, origin, put)
        : stagedOrigin(edges, outbound, origin, put, width);
    confirmed += result.complete;
    records += result.proofs;
  }
  let packets = 0;
  let projected = 0;
  for (const [slot, count] of byBatch) {
    const capacity = capacities[slot % meshLimits.routeHops];
    packets += Math.ceil(count / capacity);
    projected += Math.ceil((count * multiplier) / capacity);
  }
  return {
    strategy: width === 0 ? "selected-witness-paths" : "initial-all-then-" + width,
    players: n,
    sampledAuthors: samples,
    confirmedPercent: +((100 * confirmed) / (samples * (n - 1))).toFixed(2),
    modeledRecordsPerNode: +(records / samples).toFixed(2),
    modeledBatchedSendsPerNode: samples === n ? +(packets / n).toFixed(2) : null,
    sampledBatchedSends: packets,
    projectedBatchedSendsPerNode: samples === n || width === 0 ? +(projected / n).toFixed(2) : null,
    extrapolatedRecords: Math.round(records * multiplier),
  };
}

const sizes = process.argv.slice(2).map(Number);
for (const n of sizes.length ? sizes : [100, 1000, 10000]) {
  if (!Number.isSafeInteger(n) || n < 8 || n > 10000) throw new RangeError("Use 8 to 10000");
  for (const width of [2, 0]) console.log(JSON.stringify(model(n, n <= 1000 ? n : 96, width)));
}
