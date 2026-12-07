/** Recovered geometry from the approved anthill review: mineral earth with a recessed entrance. */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DodecahedronGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
} from "three";
const dirt = new Color(0x78513a);
const mulch = new Color(0x573620);
const warm = new Color(0x987455);
const cave = new Color(0x1b0d08);
const count = 86;
export const hillOrigin = { x: -0.59, z: 0.42 };
export function seed(i: number): number {
  const r = Math.sin((i + 1125.27) * 61.466) * 20353.991;
  return r - Math.floor(r);
}
function ridge(angle: number): number {
  return (
    1 +
    0.135 * Math.sin(angle * 3 - 0.53) +
    0.071 * Math.cos(angle * 5 + 0.23) +
    0.031 * Math.sin(angle * 11)
  );
}
function soilHeight(s: number, a: number): number {
  const lip =
    0.188 +
    0.021 * Math.sin(a * 3 + 0.72) +
    0.012 * Math.sin(a * 7 - 0.93) -
    0.042 * Math.max(0, Math.sin(a));
  if (s < 0.185) {
    const wall = Math.min(1, Math.max(0, (s - 0.113) / 0.072));
    return 0.006 + lip * wall * wall;
  }
  const slope = (1 - s) / 0.815;
  const bank = 0.027 * Math.sin(a * 3 + s * 9) * slope * Math.sin(Math.PI * s);
  const rough = (0.012 * Math.sin(a * 13 + s * 31) + 0.006 * Math.cos(a * 23 - s * 63)) * slope;
  return Math.max(0.002, lip * slope * slope + bank + rough + 0.005);
}
export function hillGround(x: number, z: number): number {
  const xx = (x - hillOrigin.x) / 0.74,
    zz = (z - hillOrigin.z) / 0.48;
  const angle = Math.atan2(zz, xx),
    radius = Math.hypot(xx, zz) / ridge(angle);
  return radius >= 1 ? 0 : soilHeight(radius, angle);
}
function moundGeometry() {
  const vertices = [],
    colors = [],
    indices = [];
  const rings = [
    0, 0.046, 0.082, 0.093, 0.107, 0.121, 0.139, 0.16, 0.19, 0.23, 0.27, 0.32, 0.37, 0.43, 0.48,
    0.52, 0.58, 0.63, 0.7, 0.77, 0.83, 0.89, 0.94, 1,
  ];
  const hue = new Color();
  for (const [j, r] of rings.entries())
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const shift = (0.01 + 0.018 * Math.sin(r * Math.PI)) * Math.cos(a * 17 + j * 0.54);
      const radial = r * ridge(a) + shift * r;
      const x = 0.74 * radial * Math.cos(a),
        z = 0.48 * radial * Math.sin(a);
      vertices.push(x, hillGround(x + hillOrigin.x, z + hillOrigin.z), z);
      const flecks = seed(i * 4487 + j * 61);
      hue.copy(dirt).lerp(flecks > 0.46 ? warm : mulch, Math.abs(flecks - 0.5) * 0.94);
      const entry = Math.max(0, (0.18 - r) / 0.18);
      hue.lerp(cave, Math.min(0.96, entry * 3.55)).multiplyScalar(0.82 + 0.28 * flecks);
      colors.push(hue.r, hue.g, hue.b);
      if (j > 0) {
        const k = j * count + i,
          n = j * count + ((i + 1) % count);
        indices.push(k, k - count, n, n, k - count, n - count);
      }
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(vertices), 3));
  geometry.setAttribute("color", new BufferAttribute(new Float32Array(colors), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
function crumbs(root: Group) {
  const pieces = new InstancedMesh(
    new DodecahedronGeometry(1, 0),
    new MeshStandardMaterial({ roughness: 0.97 }),
    420,
  );
  const pose = new Object3D(),
    tint = new Color();
  for (let i = 0; i < pieces.count; i++) {
    const heading = i * 2.39996323,
      r = 0.16 + 0.96 * Math.sqrt(seed(i * 7 + 4));
    const x = 0.76 * r * ridge(heading) * Math.cos(heading),
      z = 0.49 * r * ridge(heading) * Math.sin(heading);
    const q = 0.0028 + 0.017 * Math.pow(seed(i * 3 + 8), 3);
    const y = hillGround(x + hillOrigin.x, z + hillOrigin.z);
    pose.position.set(x, y + 0.25 * q + 0.002, z);
    pose.rotation.set(2.4 * seed(i + 7), heading, 2.17 * seed(i + 81));
    pose.scale.set(q * (1 + seed(i + 381)), q * 0.65, q * (1 + seed(i + 78)));
    pose.updateMatrix();
    tint
      .copy(dirt)
      .lerp(i % 5 > 1 ? mulch : warm, seed(i + 761) * 0.82)
      .multiplyScalar(0.75 + 0.37 * seed(i + 570));
    pieces.setColorAt(i, tint);
    pieces.setMatrixAt(i, pose.matrix);
  }
  root.add(pieces);
}
export function makeAnthill(parent: Group) {
  const bank = new Group();
  bank.position.set(hillOrigin.x, 0, hillOrigin.z);
  bank.add(
    new Mesh(moundGeometry(), new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })),
  );
  crumbs(bank);
  parent.add(bank);
}
