/** Classify import links without contacting user-supplied hosts. */
export const remotePackBytes = 8 * 1024 * 1024;
export const remoteCatalogBytes = 24 * 1024;
export const downloadTimeout = 15_000;

export interface RemotePackSource {
  url: string;
  sha256?: string;
}
export type PackImportLink = { catalog: string } | RemotePackSource;
export const packDigest = /^[0-9a-f]{64}$/u;
export const releaseId = /^[a-z][a-z0-9-]{0,39}$/u;
const dnsHost = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/u;
const blockedSuffix =
  /\.(?:localhost|local|localdomain|internal|lan|test|invalid|onion|home|arpa|example)$/u;

export function remoteInput(source: string, sha256 = ""): RemotePackSource {
  if (sha256 && !packDigest.test(sha256))
    throw Error("Enter the 64-character SHA-256 from the publisher.");
  if (source.length > 2048 || source !== source.trim() || /[\\\s]/u.test(source))
    throw Error("Invalid download URL.");
  const url = publicUrl(source);
  return { url: url.href, ...(sha256 ? { sha256 } : {}) };
}

function publicUrl(source: string): URL {
  const url = new URL(source);
  if (url.protocol !== "https:" || url.username || url.password || url.port || url.hash)
    throw Error("Use a direct HTTPS URL without credentials, an alternate port, or a fragment.");
  if (!dnsHost.test(url.hostname) || blockedSuffix.test(url.hostname))
    throw Error("A public website hostname is required.");
  return url;
}

export function parsePackLink(hash: string): PackImportLink | undefined {
  if (!hash) return undefined;
  if (hash.length > 4096) throw Error("Pack link is too long.");
  const params = new URLSearchParams(hash.slice(1));
  const catalog = params.get("catalog");
  if (catalog !== null) {
    if (params.size !== 1 || !releaseId.test(catalog)) throw Error("Invalid signed catalog link.");
    return { catalog };
  }
  return directLink(params);
}
function directLink(params: URLSearchParams): RemotePackSource | undefined {
  const url = params.get("pack");
  if (url === null) return undefined;
  const digest = params.get("sha256");
  if (params.size !== (digest === null ? 1 : 2) || params.getAll("pack").length !== 1)
    throw Error("Pack links need one download URL and may contain one checksum.");
  return remoteInput(url, digest ?? "");
}

export interface SignedRelease {
  id: string;
  version: string;
  url: string;
  kind: "glb" | "pack";
  bytes: number;
  sha256: string;
}

export function approvedReleaseUrl(source: string, catalogBase: URL, hostList: string): string {
  if (source.startsWith("releases/")) {
    if (!/^releases\/[a-z0-9][a-z0-9._-]{0,119}\.(?:glb|gopherpack)$/u.test(source))
      throw Error("Invalid app release path.");
    return new URL(source, catalogBase).href;
  }
  const { url } = remoteInput(source, "0".repeat(64));
  const hosts = hostList.split(",").map((host) => host.trim().toLowerCase());
  if (!hosts.includes(new URL(url).hostname))
    throw Error("Catalog download host is not approved by this build.");
  return url;
}
