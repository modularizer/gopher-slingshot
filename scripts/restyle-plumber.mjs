/** Refinish the built-in plumber while preserving its rig and meshopt-compressed data. */
import { readFileSync, writeFileSync } from "node:fs";
import { MeshoptDecoder } from "../apps/web/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js";

const world = new URL("../apps/web/public/", import.meta.url);
const palette = [
  ["Juniper canvas", "#2a8484"],
  ["Lagoon stitching", "#67c9ba"],
  ["Charcoal utility duck", "#363641"],
  ["Ash canvas piping", "#78717c"],
  ["Aged copper snaps", "#c38156"],
];
const linear = (value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const rgb = (hex) =>
  [1, 3, 5].map((offset) => linear(parseInt(hex.slice(offset, offset + 2), 16) / 255));

function accessor(model, bin, id) {
  const entry = model.accessors[id];
  const view = model.bufferViews[entry.bufferView];
  const ext = view.extensions?.EXT_meshopt_compression;
  if (!ext) return { entry, view, bytes: bin.subarray(view.byteOffset ?? 0) };
  const bytes = Buffer.alloc(ext.count * ext.byteStride);
  const offset = ext.byteOffset ?? 0;
  MeshoptDecoder.decodeGltfBuffer(
    bytes,
    ext.count,
    ext.byteStride,
    bin.subarray(offset, offset + ext.byteLength),
    ext.mode,
    ext.filter,
  );
  return { entry, view, bytes };
}

function removeMoustache(model, bin) {
  const part = model.meshes.find(({ name }) => name.endsWith("trim 5")).primitives[0];
  const pos = accessor(model, bin, part.attributes.POSITION);
  const idx = accessor(model, bin, part.indices);
  const isMoustache = (vertex) =>
    pos.bytes.readFloatLE((pos.entry.byteOffset ?? 0) + vertex * (pos.view.byteStride ?? 12) + 4) >
    1.87;
  const kept = [];
  for (let i = 0; i < idx.entry.count; i += 3) {
    const triangle = [0, 1, 2].map((j) =>
      idx.bytes.readUInt16LE((idx.entry.byteOffset ?? 0) + (i + j) * 2),
    );
    if (!triangle.every(isMoustache)) kept.push(...triangle);
  }
  if (kept.length === idx.entry.count) return bin;
  const buffer = Buffer.alloc(Math.ceil((kept.length * 2) / 4) * 4);
  for (const [i, vertex] of kept.entries()) buffer.writeUInt16LE(vertex, i * 2);
  part.indices = model.accessors.length;
  model.accessors.push({
    bufferView: model.bufferViews.length,
    componentType: 5123,
    count: kept.length,
    type: "SCALAR",
  });
  model.bufferViews.push({
    buffer: 0,
    byteOffset: bin.length,
    byteLength: kept.length * 2,
    target: 34963,
  });
  model.buffers[0].byteLength = bin.length + buffer.length;
  return Buffer.concat([bin, buffer]);
}

function refinish(path) {
  const input = readFileSync(path);
  if (input.toString("ascii", 0, 4) !== "glTF")
    throw Error("Expected the real GLB, not an LFS pointer");
  const length = input.readUInt32LE(12);
  const model = JSON.parse(input.subarray(20, 20 + length));
  const bin = removeMoustache(model, input.subarray(28 + length));
  for (const [i, [name, color]] of palette.entries()) {
    model.materials[i].name = name;
    model.materials[i].pbrMetallicRoughness.baseColorFactor = [...rgb(color), 1];
  }
  // Keep the work cap, drop the large contrasting front logo plate.
  const badge = model.nodes.findIndex(({ name }) => name === "Wardrobe 11-plumber trim 6");
  for (const node of model.nodes)
    if (node.children) node.children = node.children.filter((index) => index !== badge);
  const data = JSON.stringify(model);
  const padded = Math.ceil(Buffer.byteLength(data) / 4) * 4;
  const out = Buffer.alloc(28 + padded + bin.length, 0x20);
  input.copy(out, 0, 0, 20);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(padded, 12);
  out.write(data, 20);
  out.writeUInt32LE(bin.length, 20 + padded);
  out.write("BIN\0", 24 + padded, "ascii");
  bin.copy(out, 28 + padded);
  writeFileSync(path, out);
}

await MeshoptDecoder.ready;
for (const path of ["wardrobe-starter/11-plumber.glb", "gopher/11-plumber.glb"])
  refinish(new URL(path, world));
