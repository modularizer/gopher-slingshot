/** The same pack is accepted by the CLI and creator page, with strict bounds. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseAssetPack, type AssetPack } from "./format";
import { inspectPackModel } from "./model";

const folder = new URL("../../apps/web/public/asset-packs/starter/", import.meta.url);
const example = readFileSync(new URL("gopher-pack.json", folder), "utf8");
function manifest(change: (data: AssetPack) => void): string {
  const copy = parseAssetPack(example);
  change(copy);
  return JSON.stringify(copy);
}
function first<T>(rows: T[]): T {
  const row = rows[0];
  if (row === undefined) throw Error("Missing fixture row");
  return row;
}
function minimalGlb(change: (model: Record<string, unknown>) => void): ArrayBuffer {
  const model = {
    asset: { version: "2.0" },
    buffers: [{ byteLength: 36 }],
    bufferViews: [{ buffer: 0, byteLength: 36 }],
    accessors: [{ bufferView: 0, count: 3 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    nodes: [{ mesh: 0 }],
  };
  change(model);
  const content = new TextEncoder().encode(JSON.stringify(model));
  const padded = Math.ceil(content.length / 4) * 4;
  const bytes = new ArrayBuffer(padded + 28 + 36);
  const view = new DataView(bytes);
  const data = new Uint8Array(bytes);
  [0x46546c67, 2, bytes.byteLength, padded, 0x4e4f534a].forEach((v, i) => {
    view.setUint32(i * 4, v, true);
  });
  data.fill(32, 20, 20 + padded);
  data.set(content, 20);
  view.setUint32(20 + padded, 36, true);
  view.setUint32(24 + padded, 0x004e4942, true);
  return bytes;
}
describe("creator pack v1", () => {
  it("accepts the shipped example, including its two actual binary models", () => {
    const pack = parseAssetPack(example);
    expect(pack.entries.map((e) => e.kind)).toEqual([
      "costume",
      "character",
      "gear",
      "gag",
      "gag-o-gram",
    ]);
    for (const file of pack.files.filter((f) => f.kind === "model")) {
      const bytes = readFileSync(new URL(file.path, folder));
      expect(bytes.length).toBe(file.bytes);
      expect(inspectPackModel(new Uint8Array(bytes).buffer).meshes).toBeDefined();
    }
  });

  it.each([
    "../coat.glb",
    "https://example.org/coat.glb",
    "models/%2e%2e/coat.glb",
    "//coat.glb",
    "models/coat.js",
  ])("rejects unsafe or unsupported asset path %s", (path) => {
    expect(() =>
      parseAssetPack(
        manifest((pack) => {
          first(pack.files).path = path;
        }),
      ),
    ).toThrow();
  });

  it("rejects duplicate entries, oversized files, missing references and future format versions", () => {
    expect(() =>
      parseAssetPack(
        manifest((pack) => {
          pack.entries.push(first(pack.entries));
        }),
      ),
    ).toThrow(/duplicate/i);
    expect(() =>
      parseAssetPack(
        manifest((pack) => {
          first(pack.files).bytes = 9 * 1024 * 1024;
        }),
      ),
    ).toThrow(/size/);
    expect(() =>
      parseAssetPack(
        manifest((pack) => {
          first(pack.entries).model = "models/missing.glb";
        }),
      ),
    ).toThrow(/declared/);
    expect(() =>
      parseAssetPack(example.replace('"formatVersion": 1', '"formatVersion": 2')),
    ).toThrow(/version/i);
  });

  it("never admits custom scripts or permission requests", () => {
    expect(() =>
      parseAssetPack(example.replace('"entries":', '"script": "do.js", "entries":')),
    ).toThrow(/unknown field/);
    expect(() =>
      parseAssetPack(example.replace('"durationMs": 2600', '"durationMs": 99999')),
    ).toThrow(/duration/);
  });

  it("rejects remote media, scene cycles and out-of-bounds buffers before rendering", () => {
    expect(() =>
      inspectPackModel(
        minimalGlb((j) => {
          j.images = [{ uri: "https://example.org/img.png" }];
        }),
      ),
    ).toThrow(/URIs/);
    expect(() =>
      inspectPackModel(
        minimalGlb((j) => {
          j.nodes = [{ children: [0] }];
        }),
      ),
    ).toThrow(/cyclic/);
    expect(() =>
      inspectPackModel(
        minimalGlb((j) => {
          j.bufferViews = [{ buffer: 0, byteOffset: 35, byteLength: 99 }];
        }),
      ),
    ).toThrow(/buffer view/);
    expect(() =>
      inspectPackModel(
        minimalGlb((j) => {
          j.accessors = [{ count: 1_000_000 }];
        }),
      ),
    ).toThrow(/accessor/);
  });
});
