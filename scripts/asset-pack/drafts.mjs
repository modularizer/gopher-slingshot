/** Prepare draft manifests bottom-up; reject unfinished or invalid packs before writing. */
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  inspectPackBundle,
  manifestName,
  maxManifestBytes,
  parseAssetPack,
} from "../../packages/asset-packs/format.ts";
import { readInside, sha256, validateAsset } from "./files.mjs";

const zero = "0".repeat(64);
const limits = { model: 8 * 1024 * 1024, image: 512 * 1024, audio: 1024 * 1024 };

function draftManifest(text) {
  const input = JSON.parse(text);
  if (!input || typeof input !== "object" || Array.isArray(input)) return parseAssetPack(text);
  // Only generated data is replaced. The same normal validator checks all names and paths.
  if (Array.isArray(input.files)) {
    input.files = input.files.map((file) =>
      file && typeof file === "object" && !Array.isArray(file)
        ? { ...file, bytes: 1, sha256: zero }
        : file,
    );
  }
  if (Array.isArray(input.packs)) {
    input.packs = input.packs.map((child) =>
      child && typeof child === "object" && !Array.isArray(child)
        ? { ...child, sha256: zero }
        : child,
    );
  }
  return parseAssetPack(JSON.stringify(input));
}

async function stampAsset(root, prefix, file) {
  const bytes = await readInside(root, prefix + file.path, limits[file.kind], false);
  validateAsset(file, bytes);
  return { ...file, bytes: bytes.length, sha256: sha256(bytes) };
}

export async function stampFolder(root) {
  const staged = new Map();
  const knownIds = new Set();
  let seen = 0;
  let bytes = 0;
  let fileCount = 0;
  let entryCount = 0;
  async function prepare(path, depth) {
    if (depth > 6 || ++seen > 48) throw Error("Too many nested packs");
    const original = await readInside(root, path, maxManifestBytes, false);
    const pack = draftManifest(original.toString("utf8"));
    if (knownIds.has(pack.id)) throw Error("Duplicate pack ID: " + pack.id);
    knownIds.add(pack.id);
    entryCount += pack.entries.length + (pack.clips?.length ?? 0);
    fileCount += pack.files.length;
    if (entryCount > 512 || fileCount > 1024) throw Error("Too many entries or files in bundle");
    const prefix = path.slice(0, -manifestName.length);
    const files = [];
    let ownBytes = 0;
    for (const file of pack.files) {
      const stamped = await stampAsset(root, prefix, file);
      ownBytes += stamped.bytes;
      bytes += stamped.bytes;
      if (ownBytes > 24 * 1024 * 1024 || bytes > 96 * 1024 * 1024)
        throw Error("Pack or bundle exceeds byte budget");
      files.push(stamped);
    }
    const packs = [];
    for (const child of pack.packs ?? []) {
      packs.push({ path: child.path, sha256: await prepare(prefix + child.path, depth + 1) });
    }
    const formatted = Buffer.from(
      JSON.stringify({ ...pack, files, ...(packs.length ? { packs } : {}) }, null, 2) + "\n",
    );
    parseAssetPack(formatted.toString("utf8"));
    staged.set(path, { original, formatted });
    return sha256(formatted);
  }

  await prepare(manifestName, 0);
  await inspectPackBundle((path) => {
    const content = staged.get(path)?.formatted;
    if (!content) throw Error("Missing generated manifest: " + path);
    return Promise.resolve(new Uint8Array(content).buffer);
  });
  for (const [path, { original, formatted }] of staged) {
    if (!formatted.equals(original)) await writeFile(join(root, path), formatted);
  }
  return staged.size;
}
