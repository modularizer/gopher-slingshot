/** Read only manifest bytes for the picker, then assemble just the chosen gag at Send. */
import { useEffect, useState } from "react";
import { inspectPackBundle } from "../../../../packages/asset-packs/format";
import { unpackPackFile } from "./archive";
import { isGagEntry, singleGagArchive } from "./gagShare";
import { packEnabled, savedPacks, watchPackLibrary } from "./library";
import { readPackFile } from "./readPack";
import { singleGag } from "./roomGagPolicy";
import type { RoomPackBus } from "./roomPackBus";

export interface GagChoice {
  key: string;
  name: string;
  hash: string;
  member: string;
  entry: string;
}

async function availableGags(onlyName?: string): Promise<GagChoice[]> {
  const choices: GagChoice[] = [];
  for (const row of (await savedPacks()).filter(packEnabled)) {
    try {
      const blobs = await unpackPackFile(row.file);
      const members = await inspectPackBundle(async (path, max) => {
        const blob = blobs.get(path);
        if (!blob || blob.size > max) throw Error("Invalid manifest.");
        return blob.arrayBuffer();
      });
      for (const { pack } of members) {
        for (const entry of pack.entries.filter(isGagEntry)) {
          if (onlyName && onlyName !== entry.name) continue;
          choices.push({
            key: row.hash + "/" + pack.id + "/" + entry.id,
            name: entry.name,
            hash: row.hash,
            member: pack.id,
            entry: entry.id,
          });
        }
      }
    } catch {
      /* Corrupt local archives have no selectable gags. */
    }
  }
  return choices;
}

export function useGagChoices(enabled: boolean): GagChoice[] {
  const [choices, setChoices] = useState<GagChoice[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let valid = true;
    function refresh(): void {
      void availableGags().then(
        (next) => {
          if (valid) setChoices(next);
        },
        () => undefined,
      );
    }
    refresh();
    const unwatch = watchPackLibrary(refresh);
    return () => {
      valid = false;
      unwatch();
    };
  }, [enabled]);
  return choices;
}

/** The same gag already present inside an enabled bundle needs no transfer. */
export async function installedGag(hash: string, label: string) {
  const all = await savedPacks();
  const exact = all.find((row) => row.hash === hash);
  if (exact) return packEnabled(exact) ? { file: exact.file } : "disabled";
  for (const choice of await availableGags(label)) {
    const saved = all.find((row) => row.hash === choice.hash && packEnabled(row));
    if (!saved) continue;
    const bundle = await readPackFile(saved.file);
    const member = bundle.members.find(({ pack }) => pack.id === choice.member);
    if (!member) continue;
    const gag = await singleGagArchive(member, choice.entry);
    if (gag.hash === hash) return { file: gag.file };
  }
  return undefined;
}

export async function sendGagChoice(
  bus: RoomPackBus,
  choice: GagChoice,
  peer: string,
  timing: { match: string; round: number },
): Promise<void> {
  const saved = (await savedPacks()).find((p) => p.hash === choice.hash && packEnabled(p));
  const bundle = saved && (await readPackFile(saved.file));
  const member = bundle?.members.find(({ pack }) => pack.id === choice.member);
  if (!bundle || !member) throw Error("This gag is no longer enabled or saved.");
  const canonical = /^gag-[0-9a-f]{34}$/u.test(bundle.root.id) && singleGag(bundle);
  const asset = canonical
    ? { name: choice.name, hash: bundle.fingerprint, file: bundle.file() }
    : await singleGagArchive(member, choice.entry);
  if (asset.file.size > 2 * 1024 * 1024)
    throw Error("This gag is too large for a launch-time download (2 MiB).");
  const ok = bus.offer(
    peer,
    {
      label: asset.name,
      hash: asset.hash,
      purpose: "gag",
      source: { bytes: asset.file.size },
      ...timing,
    },
    asset.file,
    choice.hash,
  );
  if (!ok) throw Error("The gag wasn’t sent. The round may have advanced.");
}
