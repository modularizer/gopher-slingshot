/** Build a small, fully animated replay GLB using the existing starter geometry and authored clips. */
import { readFileSync } from "node:fs";
import type { Plugin } from "vite";
import { replayRigPath as file } from "./src/replayRigPath";
const gltf = 0x46546c67;
const jsonChunk = 0x4e4f534a;
const binChunk = 0x004e4942;
const align4 = (bytes: number): number => Math.ceil(bytes / 4) * 4;
type Index = number;
interface Clip {
  name: string;
  channels: { sampler: Index; target: { node: Index; path: string } }[];
  samplers: { input: Index; output: Index }[];
}
interface MeshoptView {
  byteOffset: number;
  byteLength: number;
  buffer: Index;
}
interface BufferView {
  byteOffset?: number;
  byteLength: number;
  buffer: Index;
  extensions?: { EXT_meshopt_compression?: MeshoptView };
}
interface Glb {
  animations: Clip[];
  nodes: { name?: string; mesh?: Index }[];
  buffers: { byteLength: number }[];
  bufferViews: BufferView[];
  accessors: { bufferView: Index }[];
}

function readGlb(path: string): { model: Glb; data: Buffer } {
  const file = readFileSync(new URL("./public/" + path, import.meta.url));
  if (file.readUInt32LE(0) !== gltf) throw new Error(path + " needs Git LFS assets materialized");
  const end = 20 + file.readUInt32LE(12);
  return {
    model: JSON.parse(file.toString("utf8", 20, end)) as Glb,
    data: file.subarray(end + 8),
  };
}

function encode(model: Glb, data: Buffer): Buffer {
  const json = Buffer.from(JSON.stringify(model));
  const bin = 20 + align4(json.length);
  const file = Buffer.alloc(bin + 8 + align4(data.length));
  file.writeUInt32LE(gltf, 0);
  file.writeUInt32LE(2, 4);
  file.writeUInt32LE(file.length, 8);
  file.writeUInt32LE(bin - 20, 12);
  file.writeUInt32LE(jsonChunk, 16);
  file.fill(32, 20, bin);
  json.copy(file, 20);
  file.writeUInt32LE(file.length - bin - 8, bin);
  file.writeUInt32LE(binChunk, bin + 4);
  data.copy(file, bin + 8);
  return file;
}

function buildReplayRig(): Buffer {
  const full = readGlb("gopher/classic.glb");
  const { model, data } = readGlb("wardrobe-starter/classic.glb");
  const [actual, fallback] = model.buffers;
  if (!actual || !fallback || actual.byteLength !== data.byteLength)
    throw new Error("Replay starter does not use the expected meshopt buffers");
  const offsets = { actual, fallback };
  const views = new Map<number, number>();
  const accessors = new Map<number, number>();
  const chunks = [data];
  function copyView(index: number): number {
    const prior = views.get(index);
    if (prior !== undefined) return prior;
    const source = full.model.bufferViews[index];
    const meshopt = source?.extensions?.EXT_meshopt_compression;
    if (!source || !meshopt || meshopt.buffer !== 0)
      throw new Error("Replay animation streams must use the source meshopt buffer");
    const count = model.bufferViews.length;
    const bytes = full.data.subarray(meshopt.byteOffset, meshopt.byteOffset + meshopt.byteLength);
    model.bufferViews.push({
      ...source,
      buffer: 1,
      byteOffset: offsets.fallback.byteLength,
      extensions: {
        EXT_meshopt_compression: { ...meshopt, byteOffset: offsets.actual.byteLength },
      },
    });
    chunks.push(bytes, Buffer.alloc(align4(bytes.length) - bytes.length));
    offsets.actual.byteLength += align4(bytes.length);
    offsets.fallback.byteLength = align4(offsets.fallback.byteLength + source.byteLength);
    views.set(index, count);
    return count;
  }
  function copyAccessor(index: number): number {
    const prior = accessors.get(index);
    if (prior !== undefined) return prior;
    const source = full.model.accessors[index];
    if (!source) throw new Error("Replay animation accessor missing");
    const count = model.accessors.length;
    model.accessors.push({ ...source, bufferView: copyView(source.bufferView) });
    accessors.set(index, count);
    return count;
  }
  addClips(model, full.model, copyAccessor);
  const result = encode(model, Buffer.concat(chunks));
  if (result.length > 1_250_000) throw new Error("The animated replay rider is over 1.25 MB");
  return result;
}

function addClips(model: Glb, full: Glb, copyAccessor: (index: number) => number): void {
  // Map by name so a future vertex simplifier can reorder the starter hierarchy. Keep the
  // starter's own morph-only Blink: the body LOD needn't share the detailed mesh's weight count.
  const names = new Map(model.nodes.map(({ name }, index) => [name, index]));
  const existing = new Set(model.animations.map(({ name }) => name));
  for (const clip of full.animations) {
    if (existing.has(clip.name)) continue;
    const converted: Clip = { ...clip, channels: [], samplers: [] };
    for (const channel of clip.channels) {
      if (channel.target.path === "weights") continue;
      const joint = full.nodes[channel.target.node]?.name;
      const node = joint ? names.get(joint) : undefined;
      const source = clip.samplers[channel.sampler];
      if (node === undefined || !source) throw new Error("Replay animation joint missing");
      const sampler = converted.samplers.length;
      converted.channels.push({ sampler, target: { ...channel.target, node } });
      converted.samplers.push({
        ...source,
        input: copyAccessor(source.input),
        output: copyAccessor(source.output),
      });
    }
    model.animations.push(converted);
  }
}

/** Serve the derived asset in dev and include it as a regular static file in production. */
export function replayRig(): Plugin {
  return {
    name: "gopher-replay-rig",
    configureServer(server) {
      let rig: Buffer | undefined;
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split("?")[0];
        if (path !== server.config.base + file && path !== "/" + file) {
          next();
          return;
        }
        try {
          rig ??= buildReplayRig();
          res.setHeader("Content-Type", "model/gltf-binary");
          res.end(rig);
        } catch (error) {
          next(error);
        }
      });
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: file, source: buildReplayRig() });
    },
  };
}
