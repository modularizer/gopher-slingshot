/** Canonical records and limits for version 1 of the signed mesh wire. */
export const meshPrefix = "rtchat-secure-mesh/1:";
export const defaultBatchItems = 32;
export const meshLimits = Object.freeze({
  payloadBytes: 4096,
  envelopeBytes: 8192,
  routeHops: 8,
  batchItems: 128,
  batchBytes: 16_384,
  seats: 128,
  signedOriginSeats: 1024,
  eventsPerSeat: 128,
  proofsPerEvent: 8,
  verificationJobs: 8,
});
export const bytes = new TextEncoder();
export type Event = Readonly<{
  author: string;
  sequence: number;
  payload: string;
  signature: string;
}>;
export type Hop = Readonly<{ to: string; signature: string }>;
export type Proof = Readonly<{ event: Event; hops: readonly Hop[] }>;

export function id(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{1,32}$/u.test(value);
}
export function isSignature(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{85}[AQgw]$/u.test(value);
}
export function fitsPayload(value: string): boolean {
  return (
    value.length <= meshLimits.payloadBytes &&
    bytes.encode(JSON.stringify(value)).length <= meshLimits.payloadBytes
  );
}
export function sequence(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 1 &&
    value <= meshLimits.eventsPerSeat
  );
}
function row(value: unknown, length: number): value is unknown[] {
  return Array.isArray(value) && value.length === length;
}
function decodeEvent(value: unknown): Event | undefined {
  if (!row(value, 4)) return;
  const [a, s, p, sig] = value;
  if (!id(a) || !sequence(s) || typeof p !== "string" || !isSignature(sig)) return;
  if (!fitsPayload(p)) return;
  return Object.freeze({ author: a, sequence: s, payload: p, signature: sig });
}
function decodeHop(value: unknown): Hop | undefined {
  if (!row(value, 2)) return;
  const [to, sig] = value;
  if (!id(to) || !isSignature(sig)) return;
  return Object.freeze({ to, signature: sig });
}
function decodePayload(entry: unknown): Proof | undefined {
  if (!row(entry, 2)) return;
  const event = decodeEvent(entry[0]);
  const route: unknown = entry[1];
  if (!event || !Array.isArray(route) || route.length > meshLimits.routeHops) return;
  const hops: Hop[] = [];
  for (const item of route) {
    const hop = decodeHop(item);
    if (!hop) return;
    hops.push(hop);
  }
  return Object.freeze({ event, hops: Object.freeze(hops) });
}

export function decodeProof(value: unknown): Proof | undefined {
  if (typeof value !== "string" || value.length > meshLimits.envelopeBytes) return;
  if (bytes.encode(value).length > meshLimits.envelopeBytes) return;
  try {
    const entry: unknown = JSON.parse(value);
    return decodePayload(entry);
  } catch {
    return;
  }
}
export function encodeProof(event: Event, hops: readonly Hop[]): string {
  return JSON.stringify([
    [event.author, event.sequence, event.payload, event.signature],
    hops.map(({ to, signature: sig }) => [to, sig]),
  ]);
}
export function encodeBatch(envelopes: readonly string[]): string {
  const packet = meshPrefix + JSON.stringify(envelopes);
  if (
    !envelopes.length ||
    envelopes.length > meshLimits.batchItems ||
    bytes.encode(packet).length > meshLimits.batchBytes
  )
    throw new RangeError("Invalid signed-mesh batch size");
  return packet;
}
export function decodeBatch(packet: unknown): string[] {
  if (
    typeof packet !== "string" ||
    packet.length > meshLimits.batchBytes ||
    !packet.startsWith(meshPrefix)
  )
    return [];
  if (bytes.encode(packet).length > meshLimits.batchBytes) return [];
  try {
    const items: unknown = JSON.parse(packet.slice(meshPrefix.length));
    if (!Array.isArray(items) || !items.length || items.length > meshLimits.batchItems) return [];
    return items.every((x): x is string => typeof x === "string") ? items : [];
  } catch {
    return [];
  }
}
