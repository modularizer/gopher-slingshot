/** A trusted build key verifies the exact catalog payload, never a key from a link. */
import {
  approvedReleaseUrl,
  packDigest,
  releaseId,
  remoteCatalogBytes,
  remotePackBytes,
  type SignedRelease,
} from "./downloadPolicy";
import { boundedPublicGet } from "./boundedFetch";
import demoKey from "./catalogPublicKey.json";

type CatalogRecord = Record<string, unknown>;
function record(input: unknown): CatalogRecord {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw Error("Invalid signed catalog.");
  return input as CatalogRecord;
}
function decode64(text: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]+$/u.test(text)) throw Error("Invalid catalog signature encoding.");
  return Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) =>
    c.charCodeAt(0),
  );
}
const releaseVersion = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/u;
function matching(value: unknown, pattern: RegExp): value is string {
  return typeof value === "string" && pattern.test(value);
}
function validBytes(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 1 &&
    value <= remotePackBytes
  );
}
function readRelease(raw: unknown): SignedRelease {
  const { id, version, url, sha256, kind, bytes } = record(raw);
  if (
    !matching(id, releaseId) ||
    !matching(version, releaseVersion) ||
    !matching(sha256, packDigest) ||
    typeof url !== "string"
  )
    throw Error("Invalid catalog release.");
  if ((kind !== "glb" && kind !== "pack") || !validBytes(bytes))
    throw Error("Invalid catalog release size or kind.");
  return { id, version, url, kind, bytes, sha256 };
}

export async function verifyCatalog(
  bytes: ArrayBuffer,
  trustedKey: JsonWebKey,
  now = Date.now(),
): Promise<SignedRelease[]> {
  if (bytes.byteLength > remoteCatalogBytes) throw Error("Catalog exceeds its size limit.");
  const envelope = record(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)));
  if (typeof envelope.payload !== "string" || typeof envelope.signature !== "string")
    throw Error("Missing catalog signature.");
  const content = decode64(envelope.payload);
  const signature = decode64(envelope.signature);
  const key = await crypto.subtle.importKey(
    "jwk",
    trustedKey,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["verify"],
  );
  if (
    signature.length !== 64 ||
    !(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, signature, content))
  )
    throw Error("Catalog signature did not verify.");
  return readCatalog(content, now);
}
function readCatalog(content: Uint8Array<ArrayBuffer>, now: number): SignedRelease[] {
  const catalog = record(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(content)));
  if (
    catalog.format !== 1 ||
    typeof catalog.expires !== "number" ||
    !Number.isSafeInteger(catalog.expires) ||
    catalog.expires <= now ||
    !Array.isArray(catalog.releases) ||
    catalog.releases.length > 32
  )
    throw Error("Invalid or expired signed catalog.");
  const releases = catalog.releases.map(readRelease);
  if (new Set(releases.map((release) => release.id)).size !== releases.length)
    throw Error("Duplicate catalog release.");
  return releases;
}

export async function lookupRelease(id: string, signal: AbortSignal): Promise<SignedRelease> {
  const base = new URL(import.meta.env.BASE_URL + "asset-packs/", location.origin);
  const configuredKey: unknown = import.meta.env.VITE_PACK_CATALOG_PUBLIC_KEY;
  const hosts: unknown = import.meta.env.VITE_PACK_APPROVED_HOSTS;
  const trustedKey: JsonWebKey =
    typeof configuredKey === "string" && configuredKey !== ""
      ? (JSON.parse(configuredKey) as JsonWebKey)
      : demoKey;
  const releases = await verifyCatalog(
    await boundedPublicGet(new URL("catalog.json", base).href, remoteCatalogBytes, signal),
    trustedKey,
  );
  const release = releases.find((item) => item.id === id);
  if (!release) throw Error("This pack is not in the current signed catalog.");
  const url = approvedReleaseUrl(release.url, base, typeof hosts === "string" ? hosts : "");
  return { ...release, url };
}
