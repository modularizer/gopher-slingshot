/** No-dependency file access, hashing and validation for creator pack tools. */
import { createHash } from "node:crypto";
import { lstat, readFile } from "node:fs/promises";
import { join } from "node:path";
import { inspectPackBundle } from "../../packages/asset-packs/format.ts";
import { checkPackMedia } from "../../packages/asset-packs/media.ts";
import { inspectPackModel } from "../../packages/asset-packs/model.ts";

export const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

export async function readInside(root, path, bytes, exact = true) {
  let name = root;
  const parts = path.split("/");
  for (const [index, part] of parts.entries()) {
    name = join(name, part);
    const info = await lstat(name);
    if (
      info.isSymbolicLink() ||
      (index === parts.length - 1 ? !info.isFile() : !info.isDirectory())
    ) {
      throw Error("Expected a regular pack file: " + path);
    }
    if (index === parts.length - 1 && (exact ? info.size !== bytes : info.size > bytes)) {
      throw Error("Size mismatch: " + path);
    }
  }
  return readFile(name);
}

export async function validateFolder(root) {
  const members = await inspectPackBundle(
    async (path, limit) => new Uint8Array(await readInside(root, path, limit, false)).buffer,
  );
  let entries = 0;
  let files = 0;
  for (const { pack, prefix } of members) {
    entries += pack.entries.length + (pack.clips?.length ?? 0);
    files += pack.files.length;
    for (const file of pack.files) {
      const path = prefix + file.path;
      const data = await readInside(root, path, file.bytes);
      if (sha256(data) !== file.sha256) throw Error("SHA-256 mismatch: " + path);
      validateAsset(file, data);
    }
  }
  return { pack: members[0].pack, packs: members.length, entries, files };
}

export function validateAsset(file, data) {
  const bytes = new Uint8Array(data).buffer;
  if (file.kind === "model") inspectPackModel(bytes);
  else checkPackMedia(file.path, bytes);
}
