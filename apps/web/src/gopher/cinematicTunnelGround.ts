/** Ground layers and a progressive excavation face for the cinematic tunnel cutaway. */
import {
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
} from "three";
import { tunnelLandSeconds, type TunnelRoute } from "./cinematicTunnelPath";

import { createTunnelSurface } from "./cinematicTunnelSurface";

const soilPalette = [
  [0, -0.18, 0x9b714c],
  [-0.18, -0.48, 0x845b3b],
  [-0.48, -1.02, 0xad7952],
  [-1.02, -1.85, 0x83503b],
  [-1.85, -2.72, 0x935d44],
  [-2.72, -3.65, 0x744336],
  [-3.65, -5.45, 0x51363a],
] as const;
const segmentCount = 106;
const tunnelBackOffset = 1.16;
type Point = readonly [number, number, number];

interface Profile {
  z: number;
  lower: number;
  upper: number;
}

interface Buffer {
  positions: number[];
  uv: number[];
}

function quad(buffer: Buffer, a: Point, b: Point, c: Point, d: Point): void {
  for (const p of [a, b, c, a, c, d]) {
    buffer.positions.push(...p);
    buffer.uv.push((p[2] - p[0]) * 0.78, (p[1] + p[0] * 0.39) * 0.78);
  }
}

function mesh(buffer: Buffer, material: MeshStandardMaterial): Mesh {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(buffer.positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(buffer.uv, 2));
  geometry.computeVertexNormals();
  return new Mesh(geometry, material);
}

function buffer(): Buffer {
  return { positions: [], uv: [] };
}

function seeded(seed: number) {
  return (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function grains(): CanvasTexture | undefined {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const rnd = seeded(15209);
  ctx.fillStyle = "#cfc2af";
  ctx.fillRect(0, 0, 96, 96);
  for (let i = 0; i < 540; i++) {
    const value = Math.round(38 + rnd() * 101);
    ctx.fillStyle = `rgba(${String(value)},${String(value)},${String(value)},${String(0.13 + rnd() * 0.35)})`;
    const x = rnd() * 96;
    const y = rnd() * 96;
    ctx.beginPath();
    ctx.ellipse(x, y, 0.3 + rnd() * 2.5, 0.15 + rnd() * 0.64, rnd() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
}

function material(color: number, texture?: CanvasTexture): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color,
    map: texture ?? null,
    roughness: 0.94,
    side: DoubleSide,
  });
}

function makeProfile(route: TunnelRoute, start: Vector3): Profile[] {
  const point = new Vector3();
  const result: Profile[] = [];
  const front = start.z + 7;
  const length = front - route.end.z + 7;
  for (let i = 0; i <= segmentCount; i++) {
    const z = front - (i * length) / segmentCount;
    let lowerTime = 0;
    let upperTime = tunnelLandSeconds;
    for (let attempt = 0; attempt < 17; attempt++) {
      const mid = (lowerTime + upperTime) / 2;
      route.sample(mid, point);
      if (point.z > z) lowerTime = mid;
      else upperTime = mid;
    }
    route.sample((lowerTime + upperTime) / 2, point);
    const bend = Math.sin(i * 0.54) * 0.042 + Math.cos(i * 2.7) * 0.026;
    const center = point.y + 0.22;
    const within = z <= route.entry.z + 0.46 && z >= route.exit.z - 0.58;
    const upper = center + 0.7 + bend;
    result.push({ z, lower: within ? center - 0.55 + bend : upper + 1, upper });
  }
  return result;
}

function profileQuad(
  output: Buffer,
  x: number,
  a: Profile,
  b: Profile,
  loA: number,
  hiA: number,
  loB: number,
  hiB: number,
): void {
  quad(output, [x, loA, a.z], [x, loB, b.z], [x, hiB, b.z], [x, hiA, a.z]);
}

function wallStrip(
  above: Buffer,
  below: Buffer,
  x: number,
  a: Profile,
  b: Profile,
  lo: number,
  hi: number,
): void {
  const aboveA = Math.min(hi, Math.max(lo, a.upper));
  const aboveB = Math.min(hi, Math.max(lo, b.upper));
  const belowA = Math.max(lo, Math.min(hi, a.lower));
  const belowB = Math.max(lo, Math.min(hi, b.lower));
  profileQuad(above, x, a, b, aboveA, hi, aboveB, hi);
  profileQuad(below, x, a, b, lo, belowA, lo, belowB);
}

function makeWalls(
  root: Group,
  profile: Profile[],
  surface: number,
  face: number,
  texture?: CanvasTexture,
): void {
  for (const [top, bottom, shade] of soilPalette) {
    const above = buffer();
    const below = buffer();
    for (let j = 1; j < profile.length; j++) {
      const a = profile[j - 1];
      const b = profile[j];
      if (!a || !b) continue;
      if (a.lower >= a.upper || b.lower >= b.upper) {
        profileQuad(
          below,
          face,
          a,
          b,
          surface + bottom,
          surface + top,
          surface + bottom,
          surface + top,
        );
      } else wallStrip(above, below, face, a, b, surface + bottom, surface + top);
    }
    root.add(mesh(above, material(shade, texture)));
    root.add(mesh(below, material(shade, texture)));
  }
}

function cavern(
  root: Group,
  profiles: Profile[],
  face: number,
  surface: number,
  texture?: CanvasTexture,
) {
  const back = face - tunnelBackOffset;
  const backing = buffer();
  const front = profiles[0]?.z ?? 0;
  const far = profiles.at(-1)?.z ?? -30;
  quad(
    backing,
    [back - 0.16, surface - 5.4, front],
    [back - 0.16, surface - 5.4, far],
    [back - 0.16, surface, far],
    [back - 0.16, surface, front],
  );
  root.add(mesh(backing, material(0x594136, texture)));
  const sides = buffer();
  const roof = buffer();
  const floor = buffer();
  const sealed = buffer();
  for (let j = 1; j < profiles.length; j++) {
    const a = profiles[j - 1];
    const b = profiles[j];
    if (!a || !b) continue;
    const loA = Math.min(surface, a.lower);
    const loB = Math.min(surface, b.lower);
    const hiA = Math.max(loA, Math.min(surface, a.upper));
    const hiB = Math.max(loB, Math.min(surface, b.upper));
    profileQuad(sides, back, a, b, loA, hiA, loB, hiB);
    profileQuad(sealed, face + 0.014, a, b, loA, hiA, loB, hiB);
    quad(
      roof,
      [face, hiA, a.z],
      [face, hiB, b.z],
      [back, hiB - 0.18, b.z],
      [back, hiA - 0.18, a.z],
    );
    quad(
      floor,
      [face, loA, a.z],
      [back, loA + 0.04, a.z],
      [back, loB + 0.04, b.z],
      [face, loB, b.z],
    );
  }
  root.add(mesh(sides, material(0x4d332c, texture)));
  root.add(mesh(roof, material(0x533329, texture)));
  root.add(mesh(floor, material(0x6e4a37, texture)));
  const unopened = mesh(sealed, material(0x996444, texture));
  root.add(unopened);
  return unopened;
}

function scatter(root: Group, profile: Profile[], surface: number, face: number) {
  const rnd = seeded(8104);
  const positions = profile.filter((_, index) => index % 3 === 1);
  const stone = new IcosahedronGeometry(1, 0);
  const gravel = new InstancedMesh(stone, material(0xb7977a), positions.length * 10);
  const unit = new Object3D();
  let count = 0;
  for (const { z, lower, upper } of positions) {
    for (let i = 0; i < 10; i++) {
      const y = surface - 0.17 - rnd() * 4.3;
      if (y >= lower - 0.12 && y <= upper + 0.12) continue;
      unit.position.set(face + 0.011, y, z + (rnd() - 0.5) * 0.4);
      unit.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      const radius = 0.018 + rnd() * 0.08;
      unit.scale.set(radius * 0.6, radius, radius * (0.8 + rnd()));
      unit.updateMatrix();
      gravel.setMatrixAt(count, unit.matrix);
      gravel.setColorAt(count, new Color(i % 4 === 0 ? 0x998e7d : 0x8c694b));
      count++;
    }
  }
  gravel.count = count;
  root.add(gravel);
}

export function createTunnelGround(route: TunnelRoute, start: Vector3) {
  const root = new Group();
  const face = start.x - 0.59;
  const texture = grains();
  const profiles = makeProfile(route, start);
  makeWalls(root, profiles, route.surface, face, texture);
  const sealed = cavern(root, profiles, face, route.surface, texture);
  const updateSurface = createTunnelSurface(
    root,
    route,
    face,
    profiles[0]?.z ?? start.z + 6,
    profiles.at(-1)?.z ?? route.end.z - 6,
    texture,
  );
  scatter(root, profiles, route.surface, face);

  return {
    root,
    texture,
    update(seconds: number, z: number): void {
      const visibleSegment = profiles.findIndex((item) => item.z <= z - 0.58);
      const cut = visibleSegment >= 0 ? visibleSegment : profiles.length - 1;
      sealed.geometry.setDrawRange(cut * 6, (profiles.length - 1 - cut) * 6);
      updateSurface(seconds);
    },
  };
}
