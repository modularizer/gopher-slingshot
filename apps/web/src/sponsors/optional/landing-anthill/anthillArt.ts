/** Recovered 51-ant batched art from the approved anthill revision. */
import {
  DynamicDrawUsage,
  type Group,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
  Vector3,
} from "three";
import { hillGround, hillOrigin, makeAnthill, seed } from "./anthillSoil";
const workers = 51,
  zeroScale = 0.000001;
interface Colony {
  abdomen: InstancedMesh;
  heads: InstancedMesh;
  legs: InstancedMesh;
}
const part = new Object3D(),
  runner = new Object3D();
function batch(parent: Group, count: number, color: number, quality = 0) {
  const mesh = new InstancedMesh(
    new SphereGeometry(1, quality || 8, quality ? 6 : 4),
    new MeshStandardMaterial({ color, roughness: 0.47 }),
    count,
  );
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  parent.add(mesh);
  return mesh;
}
function place(
  mesh: InstancedMesh,
  index: number,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  rx = 0,
  rz = 0,
): void {
  part.position.set(x, y, z);
  part.scale.set(sx, sy, sz);
  part.rotation.set(rx, 0, rz);
  part.updateMatrix();
  part.matrix.premultiply(runner.matrix);
  mesh.setMatrixAt(index, part.matrix);
}
function anatomy(colony: Colony, i: number, t: number): void {
  const { abdomen, heads, legs } = colony;
  const body = i * 2,
    limbs = i * 8;
  place(abdomen, body, 0, 0.055, -0.058, 0.037, 0.028, 0.047);
  place(abdomen, body + 1, 0, 0.049, 0.005, 0.02, 0.021, 0.032);
  place(heads, i, 0, 0.056, 0.054, 0.03, 0.025, 0.027);
  for (const [side, s] of [-1, 1].entries()) {
    place(legs, limbs + 6 + side, s * 0.018, 0.081, 0.073, 0.0033, 0.004, 0.019, 0.36, -s * 0.2);
    for (let j = 0; j < 3; j++) {
      const stride = Math.sin(t * 34 + i + j * Math.PI + side * Math.PI),
        z = 0.031 - j * 0.032;
      place(
        legs,
        limbs + j + side * 3,
        s * (0.026 + stride * 0.004),
        0.032 + Math.max(0, stride) * 0.009,
        z + stride * 0.014,
        0.031,
        0.0038,
        0.0049,
        0,
        -s * 0.6,
      );
    }
  }
}
function route(out: Vector3, t: number, i: number): void {
  const lane = i % 4,
    speed = 0.31 + 0.22 * seed(i * 11 + 5),
    distance = (t - 0.58 - i * 0.057) * speed,
    p = Math.max(0, distance);
  const fork = 0.12 + 0.08 * lane;
  const waviness = Math.sin(p * (6.1 + seed(i + 57) * 3) + i * 1.34) * (0.021 + 0.056 * lane);
  const turn = 0.1 * Math.sin(3.5 * p + i * 0.54);
  out.x = hillOrigin.x + p * 0.78 + 0.069 * Math.sin(p * 7) * Math.min(1, p * 5);
  out.z = hillOrigin.z + Math.min(1, p * 3.1) * (waviness + turn) + p * fork;
  if (distance < 0) {
    out.x = hillOrigin.x;
    out.z = hillOrigin.z;
  }
  out.y = hillGround(out.x, out.z) + 0.002;
}
export function makeAntScene(parent: Group) {
  makeAnthill(parent);
  const colony = {
    abdomen: batch(parent, workers * 2, 0x281917, 10),
    heads: batch(parent, workers, 0x76391f, 10),
    legs: batch(parent, workers * 8, 0x241510),
  };
  const at = new Vector3(),
    ahead = new Vector3();
  return (t: number): void => {
    for (let i = 0; i < workers; i++) {
      route(at, t, i);
      route(ahead, t + 0.018, i);
      runner.position.copy(at);
      runner.rotation.set(
        Math.atan2(at.y - ahead.y, Math.hypot(ahead.x - at.x, ahead.z - at.z)),
        Math.atan2(ahead.x - at.x, ahead.z - at.z),
        0,
        "YXZ",
      );
      runner.scale.setScalar(t < 0.58 + i * 0.057 ? zeroScale : 0.44 + 0.21 * seed(i + 401));
      runner.updateMatrix();
      anatomy(colony, i, t);
    }
    for (const mesh of Object.values(colony)) mesh.instanceMatrix.needsUpdate = true;
  };
}
