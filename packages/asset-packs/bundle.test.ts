/** Bundles resolve recursively, offline, with locked child manifests and scoped assets. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  assetPackHash,
  inspectPackBundle,
  manifestName,
  parseAssetPack,
  type PackInclude,
} from "./format";

const starter = new URL("../../apps/web/public/asset-packs/starter/", import.meta.url);
const realBundle = new URL("../../apps/web/public/asset-packs/starter-bundle/", import.meta.url);
const files = () => new Map<string, ArrayBuffer>();
const encode = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).buffer;
const wrap = (id: string, packs: PackInclude[]) => ({
  formatVersion: 1,
  id,
  version: "1.0.0",
  name: id,
  license: "MIT",
  packs,
});
const leaf = (id: string) => ({
  ...(JSON.parse(readFileSync(new URL(manifestName, starter), "utf8")) as { id: string }),
  id,
});
async function include(buffer: ArrayBuffer, dir: string): Promise<PackInclude> {
  return { path: "packs/" + dir + "/" + manifestName, sha256: await assetPackHash(buffer) };
}
async function fromMap(bundle: Map<string, ArrayBuffer>) {
  return inspectPackBundle((path) => {
    const bytes = bundle.get(path);
    return bytes ? Promise.resolve(bytes) : Promise.reject(Error("Missing: " + path));
  });
}

describe("nested pack bundles", () => {
  it("opens the shipped example and also opens either child independently", async () => {
    const load = (folder: URL) => (path: string) =>
      Promise.resolve(new Uint8Array(readFileSync(new URL(path, folder))).buffer);
    const tree = await inspectPackBundle(load(realBundle));
    expect(tree.map(({ pack }) => pack.id)).toEqual([
      "gopher-starter-bundle",
      "starter-wardrobe",
      "starter-mischief",
    ]);
    expect(tree[0]?.pack.entries).toEqual([]);
    const [standalone] = await inspectPackBundle(
      load(new URL("packs/starter-mischief/", realBundle)),
    );
    expect(standalone?.pack.id).toBe("starter-mischief");
    expect(standalone?.prefix).toBe("");
  });
  it("keeps same local entry IDs and overlapping file paths isolated by pack", async () => {
    const map = files();
    const first = encode(leaf("first"));
    const second = encode(leaf("second"));
    const nested = encode(wrap("middle", [await include(second, "second")]));
    map.set(
      manifestName,
      encode(wrap("outer", [await include(first, "first"), await include(nested, "middle")])),
    );
    map.set("packs/first/" + manifestName, first);
    map.set("packs/middle/" + manifestName, nested);
    map.set("packs/middle/packs/second/" + manifestName, second);
    const result = await fromMap(map);
    expect(result.map(({ depth }) => depth)).toEqual([0, 1, 1, 2]);
    expect(result[1]?.pack.entries[0]?.id).toBe(result[3]?.pack.entries[0]?.id);
    expect(result[1]?.prefix).toBe("packs/first/");
    expect(result[3]?.prefix).toBe("packs/middle/packs/second/");
  });
  it("reports missing manifests or checksum mismatch without following the child", async () => {
    const map = files();
    map.set(manifestName, encode(wrap("outer", [await include(encode(leaf("inner")), "inner")])));
    await expect(fromMap(map)).rejects.toThrow(/Missing: packs\/inner/);
    map.set("packs/inner/" + manifestName, encode(leaf("other")));
    await expect(fromMap(map)).rejects.toThrow(/SHA-256 mismatch/);
  });
  it("rejects duplicate pack IDs and any non-local include path", async () => {
    const map = files();
    const bytes = encode(leaf("same"));
    const child = await include(bytes, "child");
    map.set(manifestName, encode(wrap("same", [child])));
    map.set(child.path, bytes);
    await expect(fromMap(map)).rejects.toThrow(/Duplicate pack ID/);
    map.set(manifestName, encode(wrap("other", [{ ...child, path: "../gopher-pack.json" }])));
    await expect(fromMap(map)).rejects.toThrow(/invalid/);
  });
  it("rejects a seventh level of nesting", async () => {
    const map = files();
    const relative = "packs/child/";
    let child = encode(leaf("bottom"));
    map.set(relative.repeat(7) + manifestName, child);
    for (let level = 6; level >= 0; level--) {
      child = encode(wrap("level-" + level.toString(), [await include(child, "child")]));
      map.set(relative.repeat(level) + manifestName, child);
    }
    await expect(fromMap(map)).rejects.toThrow(/six levels/);
  });
  it("enforces the aggregate budget before any model is read", async () => {
    const map = files();
    const children = [];
    const template = parseAssetPack(readFileSync(new URL(manifestName, starter), "utf8"));
    for (let i = 0; i < 5; i++) {
      const id = "heavy-" + i.toString();
      const entry = template.entries[0];
      if (!entry) throw Error("Missing starter costume");
      const bytes = encode({
        ...template,
        id,
        files: [entry.model, "models/other.glb", "models/extra.glb"].map((path) => ({
          path,
          kind: "model",
          bytes: 8 * 1024 * 1024,
          sha256: "a".repeat(64),
        })),
        entries: [{ ...entry, icon: undefined }],
      });
      const child = await include(bytes, id);
      map.set(child.path, bytes);
      children.push(child);
    }
    map.set(manifestName, encode(wrap("heavy-outer", children)));
    await expect(fromMap(map)).rejects.toThrow(/96 MiB/);
  });
});
