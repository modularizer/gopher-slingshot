/** Load data from an explicit local folder, or from Gopher's own starter example. */
import {
  assetPackHash,
  manifestName,
  inspectPackBundle,
  type AssetPack,
  type PackFile,
} from "../../../../packages/asset-packs/format";
import { makePackFile, unpackPackFile } from "./archive";
import { checkPackMedia } from "../../../../packages/asset-packs/media";
import { inspectPackModel } from "../../../../packages/asset-packs/model";

export interface LoadedPack {
  pack: AssetPack;
  asset(path: string): Blob;
}
export interface LoadedBundle {
  root: AssetPack;
  members: LoadedPack[];
  fingerprint: string;
  file(): Blob;
}
const mime = { model: "model/gltf-binary", image: "", audio: "" };

async function verify(file: PackFile, blob: Blob): Promise<Blob> {
  if (blob.size !== file.bytes) throw Error("Size mismatch: " + file.path);
  const bytes = await blob.arrayBuffer();
  if ((await assetPackHash(bytes)) !== file.sha256) throw Error("SHA-256 mismatch: " + file.path);
  if (file.kind === "model") inspectPackModel(bytes);
  else checkPackMedia(file.path, bytes);
  const type =
    mime[file.kind] ||
    (file.kind === "image"
      ? file.path.endsWith(".webp")
        ? "image/webp"
        : "image/png"
      : file.path.endsWith(".ogg")
        ? "audio/ogg"
        : "audio/mpeg");
  return new Blob([bytes], { type });
}

type BlobReader = (path: string, limit: number) => Promise<Blob>;
async function readMember(pack: AssetPack, prefix: string, get: BlobReader): Promise<LoadedPack> {
  const blobs = new Map<string, Blob>();
  for (const file of pack.files) {
    const path = prefix + file.path;
    blobs.set(file.path, await verify({ ...file, path }, await get(path, file.bytes)));
  }
  return {
    pack,
    asset(path) {
      const blob = blobs.get(path);
      if (!blob) throw Error("Missing pack asset: " + path);
      return blob;
    },
  };
}
async function readPack(get: BlobReader): Promise<LoadedBundle> {
  const original = new Map<string, Blob>();
  const record: BlobReader = async (path, limit) => {
    const blob = await get(path, limit);
    if (blob.size > limit) throw Error("File exceeds declared size: " + path);
    original.set(path, blob);
    return blob;
  };
  const members = await inspectPackBundle(async (path, limit) =>
    (await record(path, limit)).arrayBuffer(),
  );
  const root = members[0]?.pack;
  const manifest = original.get(manifestName);
  if (!root || !manifest) throw Error("Missing pack manifest.");
  const loaded: LoadedPack[] = [];
  for (const { pack, prefix } of members) loaded.push(await readMember(pack, prefix, record));
  return {
    root,
    members: loaded,
    fingerprint: await assetPackHash(await manifest.arrayBuffer()),
    file: () => makePackFile(original),
  };
}

export async function readPackFile(file: Blob): Promise<LoadedBundle> {
  const items = await unpackPackFile(file);
  const used = new Set<string>();
  const bundle = await readPack((path) => {
    const blob = items.get(path);
    if (blob) used.add(path);
    return blob ? Promise.resolve(blob) : Promise.reject(Error("Missing pack file: " + path));
  });
  if (used.size !== items.size) throw Error("The pack file contains undeclared files.");
  return bundle;
}

export async function readLocalPack(files: readonly File[]): Promise<LoadedBundle> {
  if (files.length > 1280) throw Error("Choose just the pack folder, not the whole project.");
  const paths = new Map<string, File>();
  for (const file of files) {
    const relative = file.webkitRelativePath.split("/").slice(1).join("/");
    if (!relative || paths.has(relative)) throw Error("Open one pack folder at a time.");
    paths.set(relative, file);
  }
  return readPack((path, limit) => {
    const file = paths.get(path);
    if (!file) return Promise.reject(Error("Missing file: " + path));
    if (file.size > limit) return Promise.reject(Error("File exceeds declared size: " + path));
    return Promise.resolve(file);
  });
}

async function readBounded(url: string, maxBytes: number): Promise<Blob> {
  const response = await fetch(url, { redirect: "error", credentials: "same-origin" });
  const reader = response.body?.getReader();
  if (!response.ok || !reader) throw Error("Could not open the starter pack.");
  const data = new Uint8Array(maxBytes);
  let bytes = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      if (bytes + chunk.value.length > maxBytes)
        throw Error("Starter asset exceeds declared size.");
      data.set(chunk.value, bytes);
      bytes += chunk.value.length;
    }
  } finally {
    await reader.cancel();
  }
  return new Blob([data.slice(0, bytes)]);
}

export function readStarterPack(
  kind: "starter-bundle" | "geography-starter" = "starter-bundle",
): Promise<LoadedBundle> {
  const base = import.meta.env.BASE_URL + "asset-packs/" + kind + "/";
  return readPack((path, limit) => readBounded(base + path, limit));
}
