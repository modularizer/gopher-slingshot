/** Reject remote dependencies and unreasonable geometry before GLTFLoader sees a file. */
type ModelData = Record<string, unknown>;
function object(value: unknown): ModelData {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw Error("Invalid GLB metadata");
  return value as ModelData;
}
function rows(value: unknown, cap: number): ModelData[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > cap) throw Error("Too many GLB components");
  return value.map(object);
}
const allowed = new Set([
  "EXT_meshopt_compression",
  "KHR_mesh_quantization",
  "KHR_materials_unlit",
]);
const maxVertices = 240_000;
function assertExtensions(value: unknown): void {
  if (value === undefined) return;
  if (!Array.isArray(value) || value.some((x: unknown) => typeof x !== "string" || !allowed.has(x)))
    throw Error("Unsupported GLB extension");
}
function rejectOutsideAssets(model: ModelData): void {
  assertExtensions(model.extensionsUsed);
  assertExtensions(model.extensionsRequired);
  const todo: unknown[] = [model];
  while (todo.length) {
    const item = todo.pop();
    if (!item || typeof item !== "object") continue;
    if (Object.hasOwn(item, "uri")) throw Error("GLB must have no external or data URIs");
    for (const child of Object.values(item))
      if (child && typeof child === "object") todo.push(child);
  }
}
function checkedInt(value: unknown, min: number, max: number, label: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max)
    throw Error("Invalid GLB " + label);
  return value;
}
function accessorCount(accessors: ModelData[], index: unknown): number {
  const row = accessors[checkedInt(index, 0, accessors.length - 1, "accessor index")];
  return checkedInt(row?.count, 1, 600_000, "accessor size");
}
function boundMesh(model: ModelData): void {
  const accessors = rows(model.accessors, 768);
  for (const accessor of accessors) checkedInt(accessor.count, 1, 600_000, "accessor size");
  let vertices = 0;
  let elements = 0;
  for (const mesh of rows(model.meshes, 100)) {
    for (const primitive of rows(mesh.primitives, 32)) {
      const count = accessorCount(accessors, object(primitive.attributes).POSITION);
      vertices += count;
      elements +=
        primitive.indices === undefined ? count : accessorCount(accessors, primitive.indices);
    }
  }
  if (!vertices || vertices > maxVertices || elements > 600_000)
    throw Error("GLB exceeds geometry budget");
  rows(model.animations, 32);
}

function checkedTree(model: ModelData): void {
  const nodes = rows(model.nodes, 384);
  const parents = new Map<number, number>();
  for (const [parent, node] of nodes.entries()) {
    if (node.children === undefined) continue;
    if (!Array.isArray(node.children) || node.children.length > nodes.length)
      throw Error("Invalid GLB child list");
    for (const raw of node.children) {
      const child = checkedInt(raw, 0, nodes.length - 1, "child index");
      if (parents.has(child)) throw Error("GLB node has multiple parents");
      parents.set(child, parent);
    }
  }
  checkAncestry(parents);
}
function checkAncestry(parents: Map<number, number>): void {
  for (const i of parents.keys()) {
    const visited = new Set<number>();
    for (let node: number | undefined = i; node !== undefined; node = parents.get(node)) {
      if (visited.has(node) || visited.size > 96)
        throw Error("GLB node hierarchy is cyclic or too deep");
      visited.add(node);
    }
  }
}
const bufferLimit = 32 * 1024 * 1024;
function bufferLengths(model: ModelData, available: number): number[] {
  const buffers = rows(model.buffers, 2);
  const binary = checkedInt(buffers[0]?.byteLength, 1, available, "binary buffer");
  const fallback = buffers[1];
  if (!fallback) return [binary];
  const ext = object(object(fallback.extensions).EXT_meshopt_compression);
  if (ext.fallback !== true) throw Error("Invalid meshopt fallback");
  return [binary, checkedInt(fallback.byteLength, 1, bufferLimit, "fallback size")];
}
function viewSpan(view: ModelData, lengths: number[]): { offset: number; span: number } {
  const b = checkedInt(view.buffer, 0, lengths.length - 1, "buffer index");
  const size = lengths[b] ?? 0;
  const offset = checkedInt(view.byteOffset ?? 0, 0, size, "buffer offset");
  return { offset, span: checkedInt(view.byteLength, 1, size - offset, "buffer view size") };
}
function boundMeshopt(view: ModelData, binaryLength: number): void {
  if (view.extensions === undefined) {
    if (view.buffer !== 0) throw Error("Missing meshopt source");
    return;
  }
  const ext = object(object(view.extensions).EXT_meshopt_compression);
  if (ext.buffer !== 0) throw Error("Meshopt source must use the embedded binary buffer");
  viewSpan(ext, [binaryLength]);
  const count = checkedInt(ext.count, 1, 600_000, "meshopt count");
  const stride = checkedInt(ext.byteStride, 1, 256, "meshopt stride");
  if (count * stride !== view.byteLength)
    throw Error("Meshopt output does not match its buffer view");
}
function textureBytes(model: ModelData, views: ModelData[], binary: DataView): void {
  let pixels = 0;
  for (const image of rows(model.images, 12)) {
    const view = views[checkedInt(image.bufferView, 0, views.length - 1, "texture buffer view")];
    if (!view || view.buffer !== 0 || image.mimeType !== "image/png")
      throw Error("Pack GLB textures must be embedded PNGs");
    const { offset, span } = viewSpan(view, [binary.byteLength]);
    if (
      span < 33 ||
      binary.getUint32(offset) !== 0x89504e47 ||
      binary.getUint32(offset + 12) !== 0x49484452
    )
      throw Error("Invalid embedded PNG");
    const w = checkedInt(binary.getUint32(offset + 16), 1, 2048, "texture width");
    const h = checkedInt(binary.getUint32(offset + 20), 1, 2048, "texture height");
    pixels += w * h;
  }
  if (pixels > 8 * 1024 * 1024) throw Error("GLB exceeds decoded texture budget");
}
function boundBuffers(model: ModelData, binary: DataView): void {
  const lengths = bufferLengths(model, binary.byteLength);
  const views = rows(model.bufferViews, 768);
  let unpacked = 0;
  for (const view of views) {
    unpacked += viewSpan(view, lengths).span;
    boundMeshopt(view, lengths[0] ?? 0);
  }
  if (unpacked > bufferLimit) throw Error("GLB exceeds decompressed buffer budget");
  textureBytes(model, views, binary);
}
function jsonChunkSize(header: DataView): number {
  if (
    header.getUint32(0, true) !== 0x46546c67 ||
    header.getUint32(4, true) !== 2 ||
    header.getUint32(8, true) !== header.byteLength ||
    header.getUint32(16, true) !== 0x4e4f534a
  )
    throw Error("Expected a GLB 2.0 file");
  const size = header.getUint32(12, true);
  const end = size + 20;
  if (
    end + 8 >= header.byteLength ||
    size > 512 * 1024 ||
    size % 4 !== 0 ||
    header.getUint32(end + 4, true) !== 0x004e4942 ||
    header.getUint32(end, true) !== header.byteLength - end - 8
  )
    throw Error("Invalid GLB chunk layout");
  return size;
}
export function inspectPackModel(bytes: ArrayBuffer): ModelData {
  if (bytes.byteLength < 28 || bytes.byteLength > 8 * 1024 * 1024) throw Error("Invalid GLB size");
  const size = jsonChunkSize(new DataView(bytes));
  const model = object(
    JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(new Uint8Array(bytes, 20, size))),
  );
  if (object(model.asset).version !== "2.0") throw Error("GLB must describe glTF 2.0.");
  rejectOutsideAssets(model);
  boundBuffers(model, new DataView(bytes, size + 28));
  boundMesh(model);
  checkedTree(model);
  return model;
}
