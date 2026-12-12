/** Two-bone paw reaches, gaze, and jaw beats for the existing Classic animation rig. */
import { Quaternion, Vector3, type Object3D } from "three";

function turnToward(bone: Object3D, apparent: Vector3, wanted: Vector3, weight = 1): void {
  if (weight <= 0 || !bone.parent) return;
  const inverse = bone.parent.getWorldQuaternion(new Quaternion()).invert();
  const change = new Quaternion().setFromUnitVectors(
    apparent.clone().normalize().applyQuaternion(inverse),
    wanted.clone().normalize().applyQuaternion(inverse),
  );
  bone.quaternion.premultiply(new Quaternion().slerp(change, weight));
  bone.updateWorldMatrix(false, true);
}

function joint(root: Object3D, name: string): Object3D | undefined {
  return root.getObjectByName(name) ?? root.getObjectByName(name.replace(".", ""));
}

function paw(root: Object3D, side: "L" | "R", modelSpace: boolean) {
  const shoulder = joint(root, "UpperArm." + side);
  const elbow = joint(root, "Forearm." + side);
  const hand = joint(root, "Hand." + side);
  const p = new Vector3(),
    q = new Vector3(),
    r = new Vector3(),
    direction = new Vector3();
  const pole = new Vector3();
  const facing = new Quaternion();
  return (target: Vector3, weight: number): void => {
    if (!shoulder || !elbow || !hand || weight <= 0) return;
    shoulder.getWorldPosition(p);
    elbow.getWorldPosition(q);
    hand.getWorldPosition(r);
    const a = p.distanceTo(q),
      b = q.distanceTo(r);
    direction.copy(target).sub(p);
    const d = Math.max(Math.abs(a - b) + 0.004, Math.min(a + b - 0.004, direction.length()));
    direction.normalize();
    const adj = (a * a - b * b + d * d) / (2 * d);
    const away = Math.sqrt(Math.max(0, a * a - adj * adj));
    // Keep the elbow to the side and low while the forearm reaches across the chest.
    pole.set(side === "L" ? -1 : 1, -0.62, -0.06);
    if (modelSpace) pole.applyQuaternion(root.getWorldQuaternion(facing));
    pole.addScaledVector(direction, -pole.dot(direction)).normalize();
    const bent = p.clone().addScaledVector(direction, adj).addScaledVector(pole, away);
    turnToward(shoulder, q.sub(p), bent.sub(p), weight);
    elbow.getWorldPosition(q);
    hand.getWorldPosition(r);
    turnToward(elbow, r.sub(q), target.clone().sub(q), weight);
  };
}

export function apexActing(root: Object3D, modelSpacePaws = false) {
  const left = paw(root, "L", modelSpacePaws);
  const right = paw(root, "R", modelSpacePaws);
  const head = root.getObjectByName("Head");
  const jaw = root.getObjectByName("Jaw");
  const eyes = [joint(root, "Eye.L"), joint(root, "Eye.R")];
  return {
    left,
    right,
    look(target: Vector3, weight: number): void {
      if (!head) return;
      const face = new Vector3(0, 0, 1).applyQuaternion(head.getWorldQuaternion(new Quaternion()));
      const eyeLevel = head.getWorldPosition(new Vector3());
      eyeLevel.y += 0.025;
      const desired = target.clone().sub(eyeLevel).normalize();
      // Avoid snapping his skull 90° down as the paw lifts toward the mouth.
      desired.lerp(face, 0.29);
      turnToward(head, face, desired, weight * 0.84);
      for (const eye of eyes) {
        if (!eye) continue;
        const line = new Vector3(0, 0, 1).applyQuaternion(eye.getWorldQuaternion(new Quaternion()));
        turnToward(eye, line, desired, weight * 0.12);
      }
    },
    mouth(open: number): void {
      jaw?.rotateX(open);
    },
    mouthPoint(out: Vector3): Vector3 {
      if (jaw) return jaw.getWorldPosition(out).add(new Vector3(0, -0.023, 0.084));
      return out.copy(root.position).add(new Vector3(0, 0.53, 0.24));
    },
  };
}
