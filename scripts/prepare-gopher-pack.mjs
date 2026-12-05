/** Encode the browser gopher LOD and its skinned wardrobe without moving the rig. */
import { createRequire } from "node:module";
import { mkdir, readdir, stat } from "node:fs/promises";
import { join, resolve } from "node:path";

const [toolDirectory, inputDirectory, outputDirectory, selection] = process.argv.slice(2);
if (!toolDirectory || !inputDirectory || !outputDirectory) {
  throw new Error(
    "Usage: node scripts/prepare-gopher-pack.mjs TOOL_PREFIX INPUT_DIR OUTPUT_DIR [GLB]",
  );
}
const requireTool = createRequire(join(resolve(toolDirectory), "package.json"));
const { NodeIO } = requireTool("@gltf-transform/core");
const { ALL_EXTENSIONS, EXTMeshoptCompression } = requireTool("@gltf-transform/extensions");
const { dedup, prune, reorder, simplify } = requireTool("@gltf-transform/functions");
const { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } = await import(
  requireTool.resolve("meshoptimizer")
);
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  "meshopt.decoder": MeshoptDecoder,
  "meshopt.encoder": MeshoptEncoder,
});

function roundAccessor(accessor, step) {
  const array = accessor.getArray();
  if (!(array instanceof Float32Array)) return;
  for (let i = 0; i < array.length; i++) array[i] = Math.round(array[i] / step) * step;
}

function optimizeStreams(doc) {
  const seen = new Set();
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      for (const item of [primitive, ...primitive.listTargets()]) {
        for (const key of item.listSemantics()) {
          const channel = item.getAttribute(key);
          if (!channel || seen.has(channel)) continue;
          const step = /^NORMAL|^TANGENT/.test(key)
            ? 1 / 4096
            : key.startsWith("WEIGHTS")
              ? 0
              : 1 / 16384;
          if (step) roundAccessor(channel, step);
          if (channel.getSparse()) channel.setSparse(false);
          seen.add(channel);
        }
      }
    }
  }
}

await mkdir(outputDirectory, { recursive: true });
for (const name of (await readdir(inputDirectory)).sort()) {
  if (!name.endsWith(".glb") || (selection && name !== selection)) continue;
  const doc = await io.read(join(inputDirectory, name));
  const isBase = name === "classic.glb";
  // Keep Subpixel errors relative to a [~2.8 unit] body; preserve borders of the lids.
  await doc.transform(
    dedup(),
    simplify({
      simplifier: MeshoptSimplifier,
      ratio: isBase ? 0.28 : 0.35,
      error: isBase ? 0.0009 : 0.0014,
      lockBorder: true,
    }),
    prune({ keepLeaves: true }),
    reorder({ encoder: MeshoptEncoder, target: "size" }),
  );
  optimizeStreams(doc);
  doc
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const file = join(outputDirectory, name);
  await io.write(file, doc);
  const stats = await stat(file);
  console.log(name, stats.size);
}
