/** A shallow saddle below the hindquarters, with independent outboard strap anchors. */
import { BufferGeometry, Float32BufferAttribute, Group, Mesh } from "three";
import { bulb, ring, tube, type Coats, type Point } from "./launcherModelParts";
import type { LauncherId } from "./launcherMotion";

export const sitterYaw = Math.PI - 0.08;
export const seatCenterZ = -0.083;
const halfWidth = 0.275;
const halfDepth = 0.119;
const padding = 0.005;

// In seated character coordinates +Z points toward the face and away from the tail.
export function cradleWing(worldSide: number): Point {
  return [-worldSide * 0.495, -0.038, seatCenterZ];
}

function cushionTop(x: number, z: number): number {
  const depth = (z - seatCenterZ) / halfDepth;
  const width = x / halfWidth;

  // A very shallow cushion raises only the rear contact patch; toes hang freely off the front.
  const bolster = 0.026 * Math.exp(-(((z + 0.097) / 0.047) ** 2) - (x / 0.17) ** 2);
  return 0.006 - 0.018 * depth + 0.007 * depth * depth + 0.004 * width * width + bolster;
}

/** The top of the conservative padded seat envelope; undefined outside its planform. */
export function cradleClearanceSurface(x: number, z: number, guard = 0): number | undefined {
  const u = x / (halfWidth + guard);
  const v = (z - seatCenterZ) / (halfDepth + guard);
  if (u * u + v * v > 1) return undefined;
  return cushionTop(x, z) + (guard > 0 ? padding : 0);
}

function topPoint(radius: number, angle: number): Point {
  const x = radius * Math.cos(angle) * halfWidth;
  const z = seatCenterZ + radius * Math.sin(angle) * halfDepth;
  return [x, cushionTop(x, z), z];
}

function seatGeometry(): BufferGeometry {
  const vertices: number[] = [];
  const indices: number[] = [];
  const slices = 48;
  const rings = 6;
  for (let i = 0; i <= rings; i++) {
    for (let j = 0; j < slices; j++)
      vertices.push(...topPoint(i / rings, (j * 2 * Math.PI) / slices));
  }
  for (let j = 0; j < slices; j++) {
    const [x, y, z] = topPoint(1, (j * 2 * Math.PI) / slices);
    vertices.push(x * 0.93, y - 0.036, seatCenterZ + (z - seatCenterZ) * 0.94);
  }
  for (let i = 0; i <= rings; i++) {
    for (let j = 0; j < slices; j++) {
      const a = i * slices + j;
      const b = i * slices + ((j + 1) % slices);
      indices.push(a, b, a + slices, b, b + slices, a + slices);
    }
  }
  const base = vertices.length / 3;
  vertices.push(0, -0.039, seatCenterZ);
  for (let j = 0; j < slices; j++) {
    indices.push(base, (rings + 1) * slices + j, (rings + 1) * slices + ((j + 1) % slices));
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function trim(group: Group, m: Coats, energy: boolean): void {
  const edge = energy ? m.metal : m.grain;
  const close = Array.from({ length: 31 }, (_, i): Point => {
    const [x, y, z] = topPoint(1, (i * 2 * Math.PI) / 30);
    return [x, y - 0.012, z];
  });
  tube(group, edge, 0.009, close);
  for (const side of [-1, 1]) {
    const anchor = cradleWing(side);
    const sign = -side;
    tube(group, m.navy, 0.027, [
      [sign * 0.224, -0.028, seatCenterZ],
      [sign * 0.407, -0.036, seatCenterZ],
      anchor,
    ]);
    bulb(group, energy ? m.glow : m.gold, anchor, [0.032, 0.021, 0.029]);
    ring(group, edge, anchor, 0.022, 0.006).rotation.x = Math.PI / 2;
  }
}

export function makeCradle(body: Group, m: Coats, id: LauncherId): Group {
  const group = new Group();
  group.name = "Low butt sling";
  const energy = id === "orbital" || id === "planet";
  const material = energy
    ? m.alloy
    : id === "country"
      ? m.metal
      : id === "continent"
        ? m.orange
        : m.leather;
  const seat = new Mesh(seatGeometry(), material);
  seat.name = "Pelvis saddle";
  group.add(seat);
  trim(group, m, energy);
  body.add(group);
  return group;
}
