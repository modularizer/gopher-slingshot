/** Count real per-neighbor batch splits on the structured layout; no packet loss or round clocks. */
import { fourWayNeighbors } from "../src/layout.ts";
import { defaultBatchItems, encodeBatch, encodeProof, meshLimits } from "../src/wire.ts";

const payload = "x".repeat(50);
const proof = encodeProof(
  { author: "000001", sequence: 1, payload, signature: "a".repeat(85) + "A" },
  [],
);
const bytes = new TextEncoder();
const one = bytes.encode(encodeBatch([proof])).length;
const two = bytes.encode(encodeBatch([proof, proof])).length;
const recordBytes = two - one;
const headerBytes = one - recordBytes;
const capacity = (byteLimit, recordLimit) =>
  Math.min(recordLimit, Math.floor((byteLimit - headerBytes) / recordBytes));
const pop = (value) => {
  let x = value - ((value >>> 1) & 0x55555555);
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
};
function model(size) {
  const width = Math.ceil(size / 32);
  const peers = Array.from({ length: size }, (_, i) => fourWayNeighbors(size, i).downstream);
  const cap = capacity(meshLimits.batchBytes, defaultBatchItems);
  const bytesOnlyCap = capacity(meshLimits.batchBytes, Infinity);
  let frontier = new Uint32Array(size * width);
  let pending = new Uint32Array(size * width);
  for (let i = 0; i < size; i++) frontier[i * width + (i >>> 5)] |= 1 << (i & 31);
  const known = frontier.slice();
  const stages = [];
  let delivered = 0;
  let work = 0;
  let byteOnly = 0;
  const diameter = Math.ceil(Math.log(size) / Math.log(4));
  for (let stage = 0; stage < diameter; stage++) {
    let calls = 0;
    for (let i = 0; i < size; i++) {
      const offset = i * width;
      let count = 0;
      for (let j = 0; j < width; j++) count += pop(frontier[offset + j]);
      if (!count) continue;
      calls += Math.ceil(count / cap) * peers[i].length;
      byteOnly += Math.ceil(count / bytesOnlyCap) * peers[i].length;
      for (const seat of peers[i]) {
        const destination = seat * width;
        for (let j = 0; j < width; j++) pending[destination + j] |= frontier[offset + j];
      }
    }
    for (let i = 0; i < pending.length; i++) {
      const novel = pending[i] & ~known[i];
      pending[i] = novel;
      known[i] |= novel;
      delivered += pop(novel);
    }
    [frontier, pending] = [pending, frontier];
    pending.fill(0);
    work += calls;
    stages.push(calls);
  }
  return {
    size,
    stages: stages.length,
    allReceived: delivered === size * (size - 1),
    wireRecordBytes: recordBytes,
    caps: { current: cap, bytesOnly: bytesOnlyCap },
    avgSends: work / size,
    avgSendsBytesOnly: byteOnly / size,
  };
}

for (const n of process.argv.length > 2 ? process.argv.slice(2).map(Number) : [100, 1000, 10000]) {
  if (!Number.isInteger(n) || n < 2 || n > 10000) throw new RangeError("Model 2–10,000 slots");
  console.log(JSON.stringify(model(n)));
}
