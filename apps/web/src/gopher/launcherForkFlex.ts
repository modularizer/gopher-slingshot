/** Art-only fork deformation. The handle stays fixed and the two tie points follow the tips. */
import { Matrix4, Mesh, Vector3, type Group, type Object3D } from "three";
import type { LauncherId } from "./launcherMotion";

const bendTravel = {
  grass: 0.38,
  toothpick: 0.34,
  sapling: 0.26,
  neighborhood: 0.15,
  region: 0.07,
  country: 0,
  continent: 0,
  orbital: 0,
  planet: 0,
} satisfies Record<LauncherId, number>;

/** Ease from the immobile handle to the fork tip, with zero slope at both ends. */
function forkWeight(y: number): number {
  const t = Math.min(1, Math.max(0, (y - 0.9) / 0.65));
  return t * t * (3 - 2 * t);
}

function prepareMesh(mesh: Mesh, toFrame: Matrix4): (offset: number) => void {
  const position = mesh.geometry.getAttribute("position");
  // Inverse transform of the frame-space Z direction, including mesh scale.
  const inverse = toFrame.clone().invert().elements;
  const [dx, dy, dz] = inverse.slice(8, 11);
  if (dx === undefined || dy === undefined || dz === undefined)
    throw new Error("Missing fork transform");
  const vertex = new Vector3();
  const rest = Array.from({ length: position.count }, (_, i) => {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const height = vertex.set(x, y, z).applyMatrix4(toFrame).y;
    return { x, y, z, weight: forkWeight(height) };
  });
  // Rest-pose geometry bounds would otherwise cull a fully bent tip.
  mesh.frustumCulled = false;
  return (offset) => {
    rest.forEach(({ x, y, z, weight }, i) => {
      const bend = offset * weight;
      position.setXYZ(i, x + bend * dx, y + bend * dy, z + bend * dz);
    });
    position.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
    mesh.geometry.computeBoundingBox();
  };
}

function isMesh(node: Object3D): node is Mesh {
  return node instanceof Mesh;
}

/** Bake each mesh's rest positions, then flex from rest to avoid drift during replay. */
export function createForkFlex(frame: Group, id: LauncherId) {
  const travel = bendTravel[id];
  const deform: Array<(offset: number) => void> = [];
  if (travel) {
    frame.updateWorldMatrix(true, true);
    const inverseFrame = frame.matrixWorld.clone().invert();
    frame.traverse((node) => {
      if (isMesh(node))
        deform.push(
          prepareMesh(node, new Matrix4().multiplyMatrices(inverseFrame, node.matrixWorld)),
        );
    });
  }
  let previous = 0;
  return Object.assign(
    (load: number) => {
      const offset = load * travel;
      if (offset === previous) return;
      previous = offset;
      deform.forEach((bend) => {
        bend(offset);
      });
    },
    { travel },
  );
}
