/** Decoders and byte bounds for the voice-only RTChat channels. */
import { isSignature } from "./wire";

export const voiceLeaseMs = 8000;
export const intentLeaseMs = 12_000;
export const voiceHeader = 14;
export const maxOpusFrame = 512;
export const voiceSignatureSize = 64;
export const voiceSequenceLimit = 0xffffffff;

export type VoiceControl = [
  kind: "i" | "f",
  a: number,
  b: number,
  value: unknown,
  signature: string,
];

export function voiceControl(wire: string): VoiceControl | undefined {
  if (wire.length > 2048) return;
  let msg: unknown;
  try {
    msg = JSON.parse(wire) as unknown;
  } catch {
    return;
  }
  if (!Array.isArray(msg) || msg.length !== 5) return;
  const [kind, a, b, value, sig] = msg as unknown[];
  if ((kind !== "i" && kind !== "f") || !integer(a) || !integer(b) || !isSignature(sig)) return;
  return [kind, a, b, value, sig];
}
function integer(n: unknown): n is number {
  return Number.isSafeInteger(n);
}
function grant(pair: unknown, size: number): [number, number] | undefined {
  if (!Array.isArray(pair) || pair.length !== 2) return;
  const [slot, generation] = pair as unknown[];
  if (!integer(slot) || slot < 0 || slot >= size) return;
  if (!integer(generation) || generation < 1 || generation > voiceSequenceLimit) return;
  return [slot, generation];
}
export function voiceGrants(value: unknown, size: number, cap: number) {
  if (!Array.isArray(value) || value.length > cap) return;
  const entries = new Map<number, number>();
  for (const item of value as unknown[]) {
    const pair = grant(item, size);
    if (!pair || entries.has(pair[0])) return;
    entries.set(...pair);
  }
  return entries;
}
export function voiceFields(packet: ArrayBuffer) {
  const overhead = voiceHeader + voiceSignatureSize;
  if (packet.byteLength <= overhead || packet.byteLength > overhead + maxOpusFrame) return;
  const fields = new DataView(packet);
  const seq = fields.getUint32(6);
  if (!seq) return;
  return {
    slot: fields.getUint16(0),
    generation: fields.getUint32(2),
    seq,
    sent: fields.getUint32(10),
  };
}

export function voiceFresh(sent: number): boolean {
  const age = ((Date.now() >>> 0) - sent) | 0;
  // Wire replay bound allows modest device clock skew. Audio playout has its own much tighter deadline.
  return age <= 3000 && age >= -2500;
}
