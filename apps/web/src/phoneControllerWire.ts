/** Authenticated one-to-one phone controller messages over a separate RTChat topic. */
import { resolveCoordinateOrigin } from "./launchOrigins";
import type { PublicLaunchPrivacy } from "./publicLaunchPrivacy";

export interface ControllerAim {
  heading: number;
  elevation: number;
  power: number;
  fire: boolean;
}
export type ControllerInput =
  | ({ kind: "aim" } & ControllerAim)
  | { kind: "origin"; originId: string; launchPrivacy?: PublicLaunchPrivacy };
export type ControllerMessage =
  { kind: "hello" } | { kind: "paired"; to: string } | ControllerInput;
export type ControllerRole = "screen" | "phone";
export interface ControllerEnvelope {
  id: string;
  n: number;
  message: ControllerMessage;
}

const encoded = new TextEncoder();
const tokenPattern = /^[a-f0-9]{32}$/;
const idPattern = /^[a-f0-9]{16}$/;
const prefix = "GSC1:";

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++)
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}
export function newControllerToken(): string {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
}
export function newControllerId(): string {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(8)));
}
export function validControllerToken(token: string): boolean {
  return tokenPattern.test(token);
}
export function controllerName(role: ControllerRole, id: string): string {
  return (role === "phone" ? "GCP" : "GCS") + id;
}

export async function controllerKeys(token: string): Promise<{ topic: string; key: CryptoKey }> {
  if (!validControllerToken(token)) throw new Error("Invalid controller link");
  const secret = fromHex(token);
  const [hash, key] = await Promise.all([
    crypto.subtle.digest("SHA-256", secret),
    crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-256" }, false, [
      "sign",
      "verify",
    ]),
  ]);
  return {
    topic: "gopher-controller-" + bytesToHex(new Uint8Array(hash)).slice(0, 32),
    key,
  };
}

function record(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function within(value: unknown, low: number, high: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= low && value <= high;
}

function parseMessage(value: unknown): ControllerMessage | undefined {
  if (!record(value)) return;
  if (value.kind === "hello") return { kind: "hello" };
  if (value.kind === "paired") {
    const to = value.to;
    return typeof to === "string" && idPattern.test(to) ? { kind: "paired", to } : undefined;
  }
  if (value.kind === "origin") return parseOrigin(value.originId, value.launchPrivacy);
  return value.kind === "aim" ? parseAim(value) : undefined;
}

function parseOrigin(originId: unknown, launchPrivacy: unknown): ControllerMessage | undefined {
  if (
    typeof originId !== "string" ||
    !originId.startsWith("geo:gps:") ||
    !resolveCoordinateOrigin(originId)
  )
    return;
  if (launchPrivacy === undefined) return { kind: "origin", originId };
  if (launchPrivacy === "nearby" || launchPrivacy === "different-city") {
    return { kind: "origin", originId, launchPrivacy };
  }
  return undefined;
}

function parseAim(value: Record<string, unknown>): ControllerMessage | undefined {
  const { heading, elevation, power, fire } = value;
  if (
    !within(heading, 0, 360) ||
    !within(elevation, -90, 90) ||
    !within(power, 0, 100) ||
    typeof fire !== "boolean"
  )
    return;
  return { kind: "aim", heading, elevation, power, fire };
}

export async function signControllerMessage(
  key: CryptoKey,
  role: ControllerRole,
  id: string,
  n: number,
  message: ControllerMessage,
): Promise<string> {
  const payload = JSON.stringify({ role, id, n, message });
  const signature = await crypto.subtle.sign("HMAC", key, encoded.encode(payload));
  return prefix + bytesToHex(new Uint8Array(signature)) + payload;
}

function validSequence(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function validSender(role: ControllerRole, id: string, sender: unknown): boolean {
  const name = controllerName(role, id);
  return typeof sender === "string" && (sender === name || sender.startsWith(name + "("));
}

function parseEnvelope(
  payload: string,
  role: ControllerRole,
  sender: unknown,
): ControllerEnvelope | undefined {
  const value: unknown = JSON.parse(payload);
  if (!record(value) || value.role !== role) return;
  const { id, n } = value;
  if (
    typeof id !== "string" ||
    !idPattern.test(id) ||
    !validSequence(n) ||
    !validSender(role, id, sender)
  )
    return;
  const message = parseMessage(value.message);
  return message ? { id, n, message } : undefined;
}

export async function verifyControllerMessage(
  key: CryptoKey,
  role: ControllerRole,
  value: unknown,
  sender: unknown,
): Promise<ControllerEnvelope | undefined> {
  if (typeof value !== "string" || !value.startsWith(prefix) || value.length > 720) return;
  try {
    const signature = value.slice(prefix.length, prefix.length + 64);
    if (!/^[a-f0-9]{64}$/.test(signature)) return;
    const payload = value.slice(prefix.length + 64);
    if (await crypto.subtle.verify("HMAC", key, fromHex(signature), encoded.encode(payload)))
      return parseEnvelope(payload, role, sender);
  } catch {
    // Treat malformed peer packets as noise.
  }
  return undefined;
}
