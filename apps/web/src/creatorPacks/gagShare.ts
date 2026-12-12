/** Make a stable one-gag archive. Never send another entry, child pack or settings. */
import {
  assetPackHash,
  manifestName,
  type AssetPack,
  type PackEntry,
} from "../../../../packages/asset-packs/format";
import { makePackFile } from "./archive";
import type { LoadedPack } from "./readPack";

export function isGagEntry(entry: PackEntry): boolean {
  return entry.kind === "gag" || entry.kind === "gag-o-gram";
}

export async function singleGagArchive(loaded: LoadedPack, id: string) {
  const entry = loaded.pack.entries.find((item) => item.id === id);
  if (!entry || !(entry.kind === "gag" || entry.kind === "gag-o-gram"))
    throw Error("Choose a saved Gag-o-Gram first.");
  const clips = (loaded.pack.clips ?? []).filter((clip) => clip.gag === entry.id);
  const needed = new Set([
    entry.model,
    entry.icon,
    entry.sound,
    ...clips.map((clip) => clip.sound),
  ]);
  const files = loaded.pack.files.filter(({ path }) => needed.has(path));
  const fingerprint = await assetPackHash(
    new TextEncoder().encode(
      JSON.stringify({
        id: loaded.pack.id,
        version: loaded.pack.version,
        entry,
        clips,
        files,
      }),
    ).buffer,
  );
  const pack: AssetPack = {
    formatVersion: 1,
    id: "gag-" + fingerprint.slice(0, 34),
    version: loaded.pack.version,
    name: entry.name,
    license: loaded.pack.license,
    entries: [{ ...entry, kind: "gag-o-gram" }],
    files,
    ...(clips.length ? { clips } : {}),
  };
  const bytes = new TextEncoder().encode(JSON.stringify(pack));
  const assets = new Map<string, Blob>([[manifestName, new Blob([bytes])]]);
  for (const file of files) assets.set(file.path, loaded.asset(file.path));
  return { name: entry.name, hash: await assetPackHash(bytes.buffer), file: makePackFile(assets) };
}
