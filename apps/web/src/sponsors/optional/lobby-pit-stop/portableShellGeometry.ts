/** Soft-rimmed manufactured panels and molded plastic surface textures. */
import {
  DataTexture,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  RGBAFormat,
  Shape,
  type Vector3,
  type ColorRepresentation,
} from "three";
export function rectangle(width: number, height: number, radius: number): Shape {
  const x = -width / 2,
    y = -height / 2,
    w = width,
    h = height,
    r = Math.min(radius, w / 2, h / 2);
  const path = new Shape();
  path.moveTo(x + r, y);
  path.lineTo(x + w - r, y);
  path.quadraticCurveTo(x + w, y, x + w, y + r);
  path.lineTo(x + w, y + h - r);
  path.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  path.lineTo(x + r, y + h);
  path.quadraticCurveTo(x, y + h, x, y + h - r);
  path.lineTo(x, y + r);
  path.quadraticCurveTo(x, y, x + r, y);
  return path;
}
export function panel(
  root: Group,
  paint: MeshStandardMaterial,
  width: number,
  height: number,
  depth: number,
  corner: number,
  x: number,
  y: number,
  z: number,
  bevel = 0.008,
) {
  const shape = rectangle(width, height, corner);
  const geometry = new ExtrudeGeometry(shape, {
    depth: Math.max(0.001, depth - 2 * bevel),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 7,
    steps: 1,
  });
  geometry.translate(0, 0, -depth / 2 + bevel);
  const mesh = new Mesh(geometry, paint);
  mesh.position.set(x, y, z);
  root.add(mesh);
  return mesh;
}
export function plasticMaps() {
  const width = 128,
    pixels = new Uint8Array(width * width * 4);
  let seed = 9123;
  for (let i = 0; i < width * width; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const x = i % width,
      y = Math.floor(i / width);
    const grain = (seed >>> 24) / 255;
    const swirls = Math.sin(((x + y * 0.32) * Math.PI) / 16) * Math.sin((y * Math.PI) / 32);
    const value = Math.round(110 + 75 * grain + 19 * swirls);
    pixels.set([value, value, value, 255], i * 4);
  }
  const t = new DataTexture(pixels, width, width, RGBAFormat);
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.repeat.set(14, 14);
  t.needsUpdate = true;
  return t;
}
export function paint(color: ColorRepresentation, roughness: number, metalness = 0) {
  return new MeshStandardMaterial({ color, roughness, metalness });
}
export function anchored(root: Group, offset: Vector3, heading = 0) {
  const group = new Group();
  group.position.copy(offset);
  group.rotation.y = heading;
  root.add(group);
  return group;
}
