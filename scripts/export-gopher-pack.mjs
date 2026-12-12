/** Export exactly what the unpacked manifest declares; no extra source or executable files. */
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  inspectPackBundle,
  manifestName,
  maxManifestBytes,
} from "../packages/asset-packs/format.ts";
import { makePackFile } from "../apps/web/src/creatorPacks/archive.ts";
import { readInside, sha256, validateAsset } from "./asset-pack/files.mjs";

try {
  if (process.argv.length !== 4 || !process.argv[3]?.endsWith(".gopherpack"))
    throw Error(
      "Usage: node --experimental-strip-types scripts/export-gopher-pack.mjs <pack-folder> <new-file.gopherpack>",
    );
  const root = resolve(process.argv[2]);
  const files = new Map();
  const members = await inspectPackBundle(async (path, limit) => {
    const data = await readInside(root, path, Math.min(limit, maxManifestBytes), false);
    files.set(path, new Blob([data]));
    return Uint8Array.from(data).buffer;
  });
  if (!files.has(manifestName)) throw Error("No pack manifest.");
  for (const { pack, prefix } of members) {
    for (const asset of pack.files) {
      const path = prefix + asset.path;
      const data = await readInside(root, path, asset.bytes);
      if (sha256(data) !== asset.sha256) throw Error("SHA-256 mismatch: " + path);
      validateAsset(asset, data);
      files.set(path, new Blob([data]));
    }
  }
  const result = Buffer.from(await makePackFile(files).arrayBuffer());
  if (result.length > 8 * 1024 * 1024)
    throw Error("Pack is too large for URL import (8 MiB limit). Use folder import.");
  await writeFile(resolve(process.argv[3]), result, { flag: "wx" });
  console.log(`SHA-256: ${sha256(result)} · ${result.length} bytes`);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
