/** Measure the current skinned contact patch against the launcher saddle in scene units. */
import { Matrix4, Mesh, type Object3D, Quaternion, Vector3 } from "three";
import { cradleClearanceSurface, seatCenterZ } from "./launcherCradle";

interface Patch {
  mesh: Mesh;
  vertices: number[];
}

const clearanceMargin = 0.01;

function isMesh(item: Object3D): item is Mesh {
  return item instanceof Mesh;
}

function samplePatch(mesh: Mesh, local: Matrix4, point: Vector3): Patch {
  const total = mesh.geometry.getAttribute("position").count;
  const stride = Math.max(1, Math.floor(total / 1100));
  const vertices: number[] = [];
  for (let index = 0; index < total; index += stride) {
    mesh.getVertexPosition(index, point).applyMatrix4(local);
    if (point.y < 0.74 && Math.abs(point.x) < 0.52 && point.z < 0.17) {
      vertices.push(index);
    }
  }
  return { mesh, vertices };
}

/** Measure actual visible body and clothing vertices rather than use a nominal pelvis joint. */
export function createSeatSupport(root: Object3D): (center: Vector3, tilt: Quaternion) => number {
  const point = new Vector3();
  const local = new Matrix4();
  const inverse = new Matrix4();
  const patches: Patch[] = [];
  root.updateMatrixWorld(true);
  inverse.copy(root.matrixWorld).invert();
  root.traverseVisible((item) => {
    if (!isMesh(item)) return;
    local.multiplyMatrices(inverse, item.matrixWorld);
    const patch = samplePatch(item, local, point);
    if (patch.vertices.length) patches.push(patch);
  });

  const unrotate = new Quaternion();
  return (center, tilt) => {
    unrotate.copy(tilt).invert();
    root.updateMatrixWorld(true);
    inverse.copy(root.matrixWorld).invert();
    let delta = -Infinity;
    for (const { mesh, vertices } of patches) {
      local.multiplyMatrices(inverse, mesh.matrixWorld);
      for (const index of vertices) {
        mesh.getVertexPosition(index, point).applyMatrix4(local);
        point.sub(center).applyQuaternion(unrotate);
        point.z += seatCenterZ;
        const surface = cradleClearanceSurface(point.x, point.z, 0.008);
        if (surface === undefined) continue;
        delta = Math.max(delta, surface - point.y);
      }
    }
    return Number.isFinite(delta) ? delta + clearanceMargin : 0;
  };
}
