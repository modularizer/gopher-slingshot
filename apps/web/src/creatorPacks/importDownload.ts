/** No decoder or renderer runs as a side effect of downloading a pack. */
import { assetPackHash, type AssetPack } from "../../../../packages/asset-packs/format";
import { inspectPackModel } from "../../../../packages/asset-packs/model";
import type { PackProgress } from "./DownloadProgress";
import { makePackFile } from "./archive";
import { boundedPublicGet } from "./boundedFetch";
import { remotePackBytes, type RemotePackSource } from "./downloadPolicy";
import { readPackFile, type LoadedBundle } from "./readPack";

const glbMagic = 0x46546c67;

type Claim = RemotePackSource & { bytes?: number; kind?: "pack" | "glb" };
export async function importPackDownload(claim: Claim, signal: AbortSignal): Promise<LoadedBundle> {
  return (await verifyPackDownload(claim, signal)).bundle;
}
export async function verifyPackDownload(
  claim: Claim,
  signal: AbortSignal,
  report?: (progress: PackProgress) => void,
) {
  if (import.meta.env.VITE_PACK_URL_IMPORT === "0") throw Error("URL downloads are disabled.");
  report?.(downloadProgress(0, claim.bytes));
  const data = await boundedPublicGet(
    claim.url,
    claim.bytes ?? remotePackBytes,
    signal,
    (loaded, total) => {
      const size = claim.bytes ?? total;
      report?.(downloadProgress(loaded, size));
    },
  );
  report?.({ stage: "verify" });
  if (claim.bytes !== undefined && claim.bytes !== data.byteLength)
    throw Error("The file size changed.");
  const sha256 = await assetPackHash(data);
  if (claim.sha256 && sha256 !== claim.sha256)
    throw Error("SHA-256 mismatch. The download was discarded.");
  signal.throwIfAborted();
  const kind = claim.kind ?? typeFromPath(new URL(claim.url).pathname);
  return { bundle: await openAsset(data, sha256, kind), sha256 };
}

function downloadProgress(loaded: number, total?: number): PackProgress {
  return { stage: "download", loaded, ...(total ? { total } : {}) };
}

export async function importPackFile(file: File): Promise<LoadedBundle> {
  if (!/\.(?:glb|gopherpack)$/iu.test(file.name)) throw Error("Choose a .gopherpack or .glb file.");
  const kind = typeFromPath(file.name);
  if (kind === "pack") return readPackFile(file);
  if (file.size > remotePackBytes) throw Error("GLB exceeds the size limit.");
  const data = await file.arrayBuffer();
  return openAsset(data, await assetPackHash(data), kind);
}
function openAsset(data: ArrayBuffer, sha256: string, kind?: "pack" | "glb") {
  const glb = data.byteLength >= 4 && new DataView(data).getUint32(0, true) === glbMagic;
  if (kind && (kind === "glb") !== glb) throw Error("The download is not the specified file type.");
  return readPackFile(glb ? wrappedModel(data, sha256) : new Blob([data]));
}

function typeFromPath(path: string): "glb" | "pack" | undefined {
  const lower = path.toLowerCase();
  return lower.endsWith(".glb") ? "glb" : lower.endsWith(".gopherpack") ? "pack" : undefined;
}
function wrappedModel(data: ArrayBuffer, sha256: string): Blob {
  inspectPackModel(data);
  const model = "models/download.glb";
  const pack: AssetPack = {
    formatVersion: 1,
    id: "glb-" + sha256.slice(0, 32),
    version: "1.0.0",
    name: "Downloaded GLB",
    license: "NOASSERTION",
    files: [{ path: model, kind: "model", bytes: data.byteLength, sha256 }],
    entries: [
      {
        id: "download",
        name: "Downloaded GLB",
        model,
        kind: "gear",
        transform: {
          mount: "ground",
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          scale: 1,
        },
      },
    ],
  };
  return makePackFile(
    new Map([
      ["gopher-pack.json", new Blob([JSON.stringify(pack)])],
      [model, new Blob([data])],
    ]),
  );
}
