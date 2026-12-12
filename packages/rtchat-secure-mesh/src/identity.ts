/** Web Crypto keys and canonical signed domains; this module has no RTChat dependency. */
import { bytes, id, meshLimits, type Event } from "./wire";

const algorithm = { name: "ECDSA", namedCurve: "P-256" };
const signing = { name: "ECDSA", hash: "SHA-256" };
export type MeshIdentity = Readonly<{ privateKey: CryptoKey; publicKey: string }>;

export function hex(data: ArrayBuffer): string {
  return Array.from(new Uint8Array(data), (n) => n.toString(16).padStart(2, "0")).join("");
}
function unhex(text: string): Uint8Array<ArrayBuffer> {
  const result = new Uint8Array(text.length / 2);
  for (let i = 0; i < result.length; i++)
    result[i] = Number.parseInt(text.slice(i * 2, i * 2 + 2), 16);
  return result;
}
export async function generateMeshIdentity(): Promise<MeshIdentity> {
  const { privateKey, publicKey } = await crypto.subtle.generateKey(algorithm, false, [
    "sign",
    "verify",
  ]);
  return Object.freeze({
    privateKey,
    publicKey: hex(await crypto.subtle.exportKey("spki", publicKey)),
  });
}
export function packed(...parts: readonly unknown[]): Uint8Array<ArrayBuffer> {
  return bytes.encode(JSON.stringify(parts));
}
export async function digest(data: Uint8Array<ArrayBuffer>): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", data));
}
export async function sign(key: CryptoKey, data: Uint8Array<ArrayBuffer>): Promise<string> {
  const signature = new Uint8Array(await crypto.subtle.sign(signing, key, data));
  return btoa(String.fromCharCode(...signature))
    .replace(/\+/gu, "-")
    .replace(/\//gu, "_")
    .replace(/=+$/u, "");
}
export async function verify(
  key: CryptoKey | undefined,
  value: string,
  data: Uint8Array<ArrayBuffer>,
): Promise<boolean> {
  if (!key) return false;
  const raw = atob(value.replace(/-/gu, "+").replace(/_/gu, "/") + "==");
  const signature = Uint8Array.from(raw, (char) => char.charCodeAt(0));
  return crypto.subtle.verify(signing, key, signature, data);
}

async function importSeat(seat: string, spki: string) {
  if (!id(seat) || !/^[0-9a-f]{182}$/u.test(spki))
    throw new TypeError("Invalid mesh seat or P-256 key");
  const key = await crypto.subtle.importKey("spki", unhex(spki), algorithm, true, ["verify"]);
  const canonical = hex(await crypto.subtle.exportKey("spki", key));
  return { seat, key, canonical };
}

export async function pinRoster(
  epoch: string,
  roster: ReadonlyMap<string, string>,
  acceptance: string,
) {
  const seatLimit =
    acceptance === "signed-origin" ? meshLimits.signedOriginSeats : meshLimits.seats;
  if (!epoch || bytes.encode(epoch).length > 256 || !roster.size || roster.size > seatLimit)
    throw new RangeError("Invalid mesh epoch or roster size");
  const seats = await Promise.all([...roster].map(([seat, key]) => importSeat(seat, key)));
  seats.sort((a, b) => (a.seat < b.seat ? -1 : Number(a.seat > b.seat)));
  if (new Set(seats.map((s) => s.canonical)).size !== seats.length)
    throw new TypeError("One public key may only hold one seat");
  const publicKeys = new Map(seats.map((s) => [s.seat, s.key] as const));
  const scope = await digest(
    packed(
      "rtchat-mesh-roster-v1",
      epoch,
      acceptance,
      seats.map((s) => [s.seat, s.canonical]),
    ),
  );
  return { publicKeys, scope };
}

export function eventInput(
  scope: string,
  event: Omit<Event, "signature">,
): Uint8Array<ArrayBuffer> {
  return packed("rtchat-mesh-event-v1", scope, event.author, event.sequence, event.payload);
}

export function hopInput(
  hash: string,
  previous: string,
  sender: string,
  to: string,
): Uint8Array<ArrayBuffer> {
  return packed("rtchat-mesh-link-v1", hash, previous, sender, to);
}
