/** Targeted v2 offers only. The old automatic v1 catalog prefix is deliberately ignored. */
import { remoteInput, type RemotePackSource } from "./downloadPolicy";
export const packWirePrefix = "gopher-pack:2:";
export const packChunk = 12 * 1024;
export const roomPackLimit = 8 * 1024 * 1024;
const checksum = /^[0-9a-f]{64}$/u;
const tokenShape = /^[0-9a-f]{24}$/u;
const encoded = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u;

export type OfferSource = { bytes: number } | RemotePackSource;
export interface PackOffer {
  t: "offer";
  token: string;
  hash?: string;
  label: string;
  source: OfferSource;
  purpose: "pack" | "course" | "gag";
  match?: string;
  round?: number;
}
export type PackFrame =
  | PackOffer
  | { t: "answer"; token: string; accepted: boolean }
  | { t: "pull"; token: string; at: number }
  | { t: "part"; token: string; at: number; data: string };

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function text(value: unknown): value is string {
  return (
    typeof value === "string" && value.trim().length > 0 && value.length <= 120 && cleanText(value)
  );
}
function cleanText(value: string): boolean {
  for (const char of value) if (char < " " || char.charCodeAt(0) === 127) return false;
  return true;
}
function source(value: unknown): OfferSource | undefined {
  if (!record(value)) return;
  if (typeof value.url === "string") {
    if (value.sha256 !== undefined && typeof value.sha256 !== "string") return;
    return remoteInput(value.url, value.sha256);
  }
  const bytes = value.bytes;
  return typeof bytes === "number" &&
    Number.isSafeInteger(bytes) &&
    bytes > 0 &&
    bytes <= roomPackLimit
    ? { bytes }
    : undefined;
}
function validOptionalHash(value: unknown): value is string | undefined {
  return value === undefined || (typeof value === "string" && checksum.test(value));
}
function validPurpose(value: unknown): value is PackOffer["purpose"] {
  return value === "pack" || value === "course" || value === "gag";
}
function readOffer(value: Record<string, unknown>, token: string): PackOffer | undefined {
  const { label, purpose, hash } = value;
  if (!text(label) || !validPurpose(purpose)) return;
  if (!validOptionalHash(hash)) return;
  const payload = source(value.source);
  if (!validOfferSource(payload, purpose, hash)) return;
  const gag = purpose === "gag" ? timing(value) : undefined;
  if (purpose === "gag" && !validGagTransfer(gag, payload)) return;
  return { t: "offer", token, label, purpose, source: payload, ...(hash ? { hash } : {}), ...gag };
}
function validOfferSource(
  payload: OfferSource | undefined,
  purpose: PackOffer["purpose"],
  hash: string | undefined,
): payload is OfferSource {
  return !!payload && (!!hash || (!("bytes" in payload) && purpose !== "course"));
}
function validGagTransfer(gag: ReturnType<typeof timing>, source: OfferSource): boolean {
  return !!gag && "bytes" in source && source.bytes <= 2 * 1024 * 1024;
}
function timing(value: Record<string, unknown>): { match: string; round: number } | undefined {
  const { match, round } = value;
  if (
    typeof match !== "string" ||
    match.length < 1 ||
    match.length > 160 ||
    typeof round !== "number" ||
    !Number.isSafeInteger(round) ||
    round < 1 ||
    round > 9
  )
    return;
  return { match, round };
}
export function isPackFrame(value: unknown): value is string {
  return typeof value === "string" && value.startsWith(packWirePrefix);
}
export function encodePackFrame(frame: PackFrame): string {
  return packWirePrefix + JSON.stringify(frame);
}
export function decodePackFrame(value: string): PackFrame | undefined {
  if (!isPackFrame(value) || value.length > 18_000) return;
  try {
    const raw: unknown = JSON.parse(value.slice(packWirePrefix.length));
    if (!record(raw) || typeof raw.token !== "string" || !tokenShape.test(raw.token)) return;
    return readFrame(raw, raw.token);
  } catch {
    return;
  }
}
function readFrame(raw: Record<string, unknown>, token: string): PackFrame | undefined {
  if (raw.t === "offer") return readOffer(raw, token);
  if (raw.t === "answer" && typeof raw.accepted === "boolean")
    return { t: "answer", token, accepted: raw.accepted };
  if (!offset(raw.at)) return;
  if (raw.t === "pull") return { t: "pull", token, at: raw.at };
  return raw.t === "part" && dataField(raw.data)
    ? { t: "part", token, at: raw.at, data: raw.data }
    : undefined;
}
function dataField(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= (packChunk / 3) * 4 &&
    encoded.test(value)
  );
}
function offset(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value < roomPackLimit &&
    value % packChunk === 0
  );
}
