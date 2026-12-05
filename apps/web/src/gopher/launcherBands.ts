/** Animate a continuous elastic span between the fork and the moving saddle. */
import { CylinderGeometry, Group, Mesh, Vector3 } from "three";
import type { MeshStandardMaterial } from "three";
import { cradleWing } from "./launcherCradle";
import type { Point } from "./launcherModelParts";

const segments = 14;
const up = new Vector3(0, 1, 0);

export function makeTether(
  parent: Group,
  material: MeshStandardMaterial,
  radius: number,
  anchor: Point,
  side: number,
): (end: Vector3, tension: number, flutter: number, forkTravel: number) => void {
  const group = new Group();
  group.name = side < 0 ? "Left saddle elastic" : "Right saddle elastic";
  parent.add(group);
  const geometry = new CylinderGeometry(radius, radius, 1, 8);
  const pieces = Array.from({ length: segments }, () => {
    const part = new Mesh(geometry, material);
    group.add(part);
    return part;
  });
  const mount = new Vector3(...anchor);
  const start = mount.clone().add(new Vector3(side * 0.055, 0, 0.047));
  // A visible fixed cheek at the fork tip moves the elastic's first span out of the opening.
  const throat = start.clone().sub(mount);
  const eye = new Mesh(
    new CylinderGeometry(radius * 1.21, radius * 1.21, throat.length(), 8),
    material,
  );
  eye.position.copy(mount).addScaledVector(throat, 0.5);
  eye.quaternion.setFromUnitVectors(up, throat.normalize());
  eye.name = side < 0 ? "Left fork tie" : "Right fork tie";
  parent.add(eye);
  const eyeRestZ = eye.position.z;
  const a = start.clone();
  const b = start.clone();
  const delta = new Vector3();

  return (end, tension, flutter, forkTravel) => {
    eye.position.z = eyeRestZ + forkTravel;
    start.z = mount.z + 0.047 + forkTravel;
    const slack = (1 - tension) ** 2;
    const droop = Math.min(0.095, start.distanceTo(end) * 0.12) * slack;
    a.copy(start);
    pieces.forEach((piece, i) => {
      const t = (i + 1) / segments;
      const envelope = 4 * t * (1 - t);
      b.lerpVectors(start, end, t);
      b.y -= envelope * droop;
      b.x += envelope * side * (0.027 * slack + flutter * 0.034);
      delta.subVectors(b, a);
      piece.position.copy(a).addScaledVector(delta, 0.5);
      // The elastic narrows slightly as it stretches. Keep a conservative measuring radius.
      piece.scale.set(1 - tension * 0.18, delta.length() + 0.002, 0.46 - tension * 0.09);
      piece.quaternion.setFromUnitVectors(up, delta.normalize());
      a.copy(b);
    });
  };
}

/** Mounted eyelet center, expressed in world coordinates for connection to the band. */
export function bandTarget(pouch: Group, side: number, result: Vector3): Vector3 {
  return pouch.localToWorld(result.set(...cradleWing(side)));
}
