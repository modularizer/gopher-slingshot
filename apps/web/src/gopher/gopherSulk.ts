/** A wardrobe-only dejected posture, layered over Idle and mirrored to the outfit rig. */
import { Quaternion, Vector3, type Object3D } from "three";

const slumps = [
  ["Chest", 0.13],
  ["Neck", 0.28],
  ["Head", 0.36],
  ["Tail", -0.2],
] as const;

export function gopherSulk(model: Object3D) {
  const joints = slumps.flatMap(([name, angle]) => {
    const joint = model.getObjectByName(name);
    return joint ? [{ joint, angle, original: new Quaternion() }] : [];
  });
  const axis = new Vector3(1, 0, 0);
  const delta = new Quaternion();
  let touched = false;
  return {
    restore(): void {
      if (!touched) return;
      for (const { joint, original } of joints) joint.quaternion.copy(original);
      touched = false;
    },
    apply(weight: number): void {
      for (const { joint, angle, original } of joints) {
        original.copy(joint.quaternion);
        joint.quaternion.multiply(delta.setFromAxisAngle(axis, angle * weight));
      }
      touched = true;
    },
  };
}
