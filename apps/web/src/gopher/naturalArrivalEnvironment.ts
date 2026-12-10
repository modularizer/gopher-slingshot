/** Shared modeled arrival ground for scored flights when a panorama isn't ready. */
import {
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  type BufferGeometry,
  type Vector3,
} from "three";
import { cinemaRandom } from "./cinematicFlight";
import type { WildTerrain } from "./wildLandingTerrain";

const groundColors: Record<WildTerrain, [number, number]> = {
  ocean: [0x336c84, 0x336c84],
  forest: [0x353927, 0x69774c],
  dry: [0x805539, 0xb99470],
  open: [0x536134, 0x9b9962],
  mountain: [0x5b5249, 0x8d8a77],
  snow: [0x899da6, 0xbcc7ca],
};

function sculptGround(terrain: WildTerrain) {
  const size = terrain === "ocean" ? 200 : 110;
  const geometry = new PlaneGeometry(size, size, 48, 48);
  geometry.rotateX(-Math.PI / 2);
  const coordinates = geometry.attributes.position;
  if (!coordinates) throw new Error("No arrival terrain vertices");
  const [dark, light] = groundColors[terrain];
  const darker = new Color(dark);
  const lighter = new Color(light);
  const tint = new Color();
  const colors: number[] = [];
  for (let i = 0; i < coordinates.count; i++) {
    const x = coordinates.getX(i);
    const z = coordinates.getZ(i);
    const radius = Math.hypot(x, z);
    const dip = Math.min(1, Math.max(0, (radius - 6) / 14));
    const bands = Math.sin(x * 0.31 + Math.cos(z * 0.41)) * Math.sin(z * 0.46 - x * 0.18);
    const grit = Math.sin(z * 3.09 + x * 3.77) * Math.sin(x * 2.11 - z * 1.93);
    const relief = terrain === "mountain" ? 1.8 : 0.52;
    if (terrain !== "ocean") coordinates.setY(i, (0.59 * bands + 0.18 * grit) * relief * dip);
    tint.copy(darker).lerp(lighter, 0.53 + 0.31 * bands + 0.12 * grit);
    colors.push(tint.r, tint.g, tint.b);
  }
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return new Mesh(geometry, new MeshStandardMaterial({ vertexColors: true, roughness: 0.94 }));
}

type ScatterSpot = { x: number; z: number; scale: number; angle: number };

function spots(count: number, seed: number, near: number, far: number): ScatterSpot[] {
  const random = cinemaRandom(seed);
  return Array.from({ length: count }, (_, index) => {
    const angle = index * 2.39996 + random() * 0.85;
    const radius = near + (far - near) * random();
    return {
      x: Math.sin(angle) * radius,
      z: Math.cos(angle) * radius,
      scale: 0.65 + 0.86 * random(),
      angle,
    };
  });
}

function instances(
  geometry: BufferGeometry,
  list: ScatterSpot[],
  color: number,
  shape: [number, number, number],
  up: number,
) {
  const mesh = new InstancedMesh(
    geometry,
    new MeshStandardMaterial({ color, roughness: 0.88, flatShading: true }),
    list.length,
  );
  const stamp = new Object3D();
  const tint = new Color();
  for (const [i, spot] of list.entries()) {
    stamp.position.set(spot.x, up * spot.scale, spot.z);
    stamp.rotation.y = spot.angle;
    stamp.scale.set(shape[0] * spot.scale, shape[1] * spot.scale, shape[2] * spot.scale);
    stamp.updateMatrix();
    mesh.setMatrixAt(i, stamp.matrix);
    mesh.setColorAt(i, tint.setScalar(0.75 + (i % 5) * 0.09));
  }
  return mesh;
}

function trees(stage: Group): void {
  const locations = spots(76, 8821, 7.5, 51);
  stage.add(
    instances(new CylinderGeometry(0.13, 0.28, 1, 8), locations, 0x4d3729, [1, 3.5, 1], 1.6),
    instances(new IcosahedronGeometry(1, 2), locations, 0x354b32, [2.15, 1.8, 2.3], 3.02),
    instances(
      new IcosahedronGeometry(1, 2),
      locations.map((spot) => ({ ...spot, x: spot.x + 0.39, z: spot.z + 0.22 })),
      0x546b3c,
      [1.45, 1.62, 1.5],
      4.17,
    ),
  );
}

export function naturalArrivalEnvironment(at: Vector3, terrain: WildTerrain): Group {
  const stage = new Group();
  // Ride and receive props share the same contact plane, regardless of the engine's elevation.
  stage.position.set(at.x, terrain === "ocean" ? 0 : at.y - 0.19, at.z);
  stage.add(sculptGround(terrain));
  if (terrain === "ocean") return stage;
  if (terrain === "forest") trees(stage);
  const rocky = terrain === "mountain" || terrain === "dry";
  stage.add(
    instances(
      new IcosahedronGeometry(1, 1),
      spots(rocky ? 88 : 42, 1561, 2.8, 44),
      rocky ? 0x8a7764 : 0x716c4f,
      rocky ? [0.69, 0.38, 0.5] : [0.31, 0.17, 0.24],
      0.04,
    ),
  );
  if (terrain !== "snow")
    stage.add(
      instances(
        new IcosahedronGeometry(1, 1),
        spots(100, 13419, 3.6, 36),
        terrain === "dry" ? 0x8c854c : 0x62704b,
        [0.34, 0.28, 0.37],
        0.12,
      ),
    );
  return stage;
}
