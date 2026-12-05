/** Validate real browser Meshopt decoding, shared binds, and retained animation channels. */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile, readdir, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [toolDirectory, sourceGlb, assets = "apps/web/public/gopher"] = process.argv.slice(2);
if (!toolDirectory || !sourceGlb) {
  throw new Error(
    "Usage: node scripts/prepare-gopher-verify.mjs TOOL_PREFIX SOURCE_GLB [ASSETS_DIR]",
  );
}
const requireTool = createRequire(join(resolve(toolDirectory), "package.json"));
const requireWeb = createRequire(new URL("../apps/web/package.json", import.meta.url));
const decoderPath = requireWeb.resolve("three/addons/libs/meshopt_decoder.module.js");
const { MeshoptDecoder } = await import(pathToFileURL(decoderPath).href);
const { NodeIO } = requireTool("@gltf-transform/core");
const { ALL_EXTENSIONS } = requireTool("@gltf-transform/extensions");
await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ "meshopt.decoder": MeshoptDecoder });

function joints(root) {
  const skins = root.listSkins();
  assert.equal(skins.length, 1);
  const [skin] = skins;
  assert.equal(skin.listJoints().length, 22);
  return {
    joints: skin.listJoints().map((joint) => [joint.getName(), joint.getMatrix()]),
    binds: [...skin.getInverseBindMatrices().getArray()],
  };
}

function clips(root) {
  return root.listAnimations().map((clip) => ({
    name: clip.getName(),
    channels: clip.listChannels().map((channel) => {
      const sampler = channel.getSampler();
      return [
        channel.getTargetNode().getName(),
        channel.getTargetPath(),
        sampler.getInterpolation(),
        [...sampler.getInput().getArray()],
        [...sampler.getOutput().getArray()],
      ];
    }),
  }));
}

function meshStats(root) {
  let vertices = 0;
  let triangles = 0;
  let morphs = 0;
  for (const mesh of root.listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      const position = primitive.getAttribute("POSITION");
      assert(position && position.getArray().every(Number.isFinite));
      const count = position.getCount();
      vertices += count;
      assert(primitive.getAttribute("JOINTS_0"), mesh.getName());
      assert(primitive.getAttribute("WEIGHTS_0"), mesh.getName());
      const indices = primitive.getIndices().getArray();
      assert(
        indices.every((i) => i >= 0 && i < count),
        mesh.getName(),
      );
      triangles += indices.length / 3;
      for (const target of primitive.listTargets()) {
        const position = target.getAttribute("POSITION");
        assert(position && position.getCount() === count, mesh.getName());
        assert(position.getArray().every(Number.isFinite), mesh.getName());
        morphs++;
      }
    }
  }
  assert(vertices > 0 && triangles > 0);
  return { vertices, triangles, morphs };
}

function baseChecks(root, source) {
  assert.deepEqual(clips(root), clips(source), "Animation channels changed in the web LOD");
  assert.equal(root.listAnimations().length, 19);
  assert.equal(root.listTextures().length, 3);
  const main = root.listMeshes().find((mesh) => mesh.getName().includes("Continuous resurface"));
  const eyelids = root.listMeshes().find((mesh) => mesh.getName().includes("Independent upper"));
  assert.equal(main.listPrimitives()[0].listTargets().length, 61);
  assert.equal(eyelids.listPrimitives()[0].listTargets().length, 10);
  return new Set(main.getExtras().targetNames);
}

const rosterIndex = await readFile(
  new URL("../apps/web/public/characters/index.json", import.meta.url),
  "utf8",
);
const desired = JSON.parse(rosterIndex).map(({ src }, i) =>
  i === 0
    ? "classic.glb"
    : src
        .split("/")
        .at(-1)
        .replace(/\.png$/, ".glb"),
);
const files = (await readdir(assets)).filter((file) => file.endsWith(".glb"));
assert.equal(files.length, 20);
assert.deepEqual(files.slice().sort(), desired.slice().sort());
const source = (await io.read(sourceGlb)).getRoot();
const expected = joints(source);
const classic = (await io.read(join(assets, "classic.glb"))).getRoot();
const classicBinds = joints(classic);
assert.deepEqual(classicBinds.binds, expected.binds, "Inverse binds differ from source");
for (const [i, [name, matrix]] of classicBinds.joints.entries()) {
  const [expectedName, expectedMatrix] = expected.joints[i];
  assert.equal(name, expectedName);
  assert(
    matrix.every((value, j) => Math.abs(value - expectedMatrix[j]) <= 2e-7),
    name,
  );
}
const bodyTargets = baseChecks(classic, source);
for (const name of desired) {
  const file = join(assets, name);
  const { size } = await stat(file);
  const isBase = name === "classic.glb";
  assert(size <= (isBase ? 15_000_000 : 2_000_000), name + " exceeds its runtime budget");
  const root = isBase ? classic : (await io.read(file)).getRoot();
  assert.deepEqual(joints(root), classicBinds, name + " joint rest space does not match Classic");
  const stats = meshStats(root);
  if (!isBase) {
    assert.equal(root.listAnimations().length, 0, name + " duplicated the base animation set");
    assert(stats.morphs > 0, name + " lost the fabric correctives");
    for (const mesh of root.listMeshes()) {
      const targets = mesh.listPrimitives()[0].listTargets();
      const names = mesh.getExtras().targetNames ?? [];
      assert.equal(targets.length, names.length);
      assert(names.every((name) => bodyTargets.has(name)));
    }
  }
  console.log(name, size, JSON.stringify(stats));
}
