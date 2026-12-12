/** Give the shared real gopher a front-facing nose anchor and a paw that reaches up to the lens. */
import { BufferGeometry, Mesh, Vector3, type Object3D, type PerspectiveCamera } from "three";
import type { GopherModel } from "./gopher/gopherModel";
import { apexActing } from "./sponsors/apex/apexActing";
import type { globeLandingBeat } from "./globeLandingTiming";

type Beat = ReturnType<typeof globeLandingBeat>;

function isNose(node: Object3D | undefined): node is Mesh {
  return node instanceof Mesh && node.geometry instanceof BufferGeometry;
}

/** Sample vertices on the posed nose instead of eyeballing a camera target behind the muzzle. */
function nosePosition(model: GopherModel) {
  let shape: Mesh | undefined;
  model.root.traverse((node) => {
    if (isNose(node) && /chestnut.*nose/i.test(node.name)) shape = node;
  });
  const vertex = new Vector3();
  return (target: Vector3): Vector3 => {
    if (!isNose(shape)) return model.root.localToWorld(target.set(0, 0.74, 0.26));
    const count = shape.geometry.attributes.position?.count ?? 0;
    if (!count) return model.root.localToWorld(target.set(0, 0.74, 0.26));
    const stride = Math.max(1, Math.floor(count / 28));
    let samples = 0;
    target.set(0, 0, 0);
    for (let index = 0; index < count; index += stride) {
      shape.getVertexPosition(index, vertex);
      target.add(vertex);
      samples++;
    }
    return shape.localToWorld(target.multiplyScalar(1 / samples));
  };
}

export function animateGlobeGopher(model: GopherModel) {
  const poseNose = nosePosition(model);
  const acting = apexActing(model.root);
  const hand = new Vector3();
  const projected = new Vector3();
  return {
    pose(t: number, beat: Beat, nose: Vector3) {
      model.root.position.set(0, 0.009 * Math.sin(t * 5) * beat.local, 0);
      model.root.rotation.set(0, 0.09 * beat.peek - 0.12 * beat.paw, 0);
      model.pose("Sniff", Math.min(0.91, Math.max(0.05, (t - 1.5) / 3.65)), {
        clip: "Idle",
        progress: 0.17 + 0.08 * Math.sin(t * 2.4),
        weight: 1 - beat.peek * 0.82,
      });
      poseNose(nose);
    },
    wipe(camera: PerspectiveCamera, beat: Beat) {
      if (beat.paw <= 0) return;
      camera.updateMatrixWorld();
      projected.set(beat.wipe * 1.52 - 0.74, 0.22 - 0.45 * beat.wipe, 0.93);
      hand.copy(projected).unproject(camera);
      acting.left(hand, beat.paw * 0.98);
      acting.look(hand, beat.paw * 0.28);
      acting.mouth(0.12 * beat.paw);
    },
  };
}
