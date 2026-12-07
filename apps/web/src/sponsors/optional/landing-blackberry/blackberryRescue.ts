/** The approved bramble-eating beat plays before the usual forest pickup; juice lasts through pickup. */
import { Quaternion, Vector3, type PerspectiveCamera, type Scene } from "three";
import { fade } from "../../../gopher/cinematicFlight";
import { disposeTurntableArt } from "../../../gopher/disposeTurntableArt";
import type { GopherModel } from "../../../gopher/gopherModel";
import { oceanRescueSeconds } from "../../../gopher/oceanRescue";
import { createTerrainRescue } from "../../../gopher/terrainRescue";
import { apexActing } from "../../apex/apexActing";
import { blackberryArt, juiceStain } from "./blackberryArt";

const pickupDelay = 4.8;
export const blackberryRescueDuration = pickupDelay + oceanRescueSeconds;
const stainBeat = 2.93;
export function blackberryBeat(t: number) {
  return {
    emerge: fade(0.02, 0.81, t),
    reach: fade(1.25, 2.4, t) * (1 - fade(3.36, 4.02, t)),
    bite: fade(2.55, 2.95, t) * (1 - fade(3.4, 3.96, t)),
    stained: t >= stainBeat,
  };
}

function stainActor(gopher: GopherModel) {
  const mark = juiceStain();
  const root = gopher.root;
  const jaw = root.getObjectByName("Jaw");
  const head = root.getObjectByName("Head") ?? root;
  const forward = new Vector3();
  const at = new Vector3();
  const orientation = new Quaternion();
  return {
    draw(visible: boolean): void {
      if (visible && !mark.parent) {
        if (jaw) {
          head.getWorldQuaternion(orientation);
          jaw.getWorldPosition(at);
          forward.set(0, 0.015, 0.088).applyQuaternion(orientation);
          mark.position.copy(head.worldToLocal(at.add(forward)));
        } else mark.position.set(0, 0.6, 0.3);
        head.add(mark);
      }
      mark.visible = visible;
    },
    dispose(): void {
      mark.removeFromParent();
      disposeTurntableArt(mark);
    },
  };
}

function drawForestCamera(camera: PerspectiveCamera, touchdown: Vector3, t: number) {
  const settle = fade(0.05, 1.09, t);
  const close = fade(1.25, 3.0, t) * (1 - fade(3.8, 4.68, t));
  const portrait = Math.max(0, 0.9 / camera.aspect - 1);
  const eye = new Vector3(
    1.55 - close * 0.87,
    1.39 - close * 0.14,
    5.16 + portrait * 1.78 - close * 1.52,
  ).add(touchdown);
  camera.position.lerp(eye, settle);
  if (settle > 0) camera.lookAt(touchdown.x - 0.27, touchdown.y + 0.61, touchdown.z + 0.03);
  camera.fov += (39 - camera.fov) * settle;
  camera.updateProjectionMatrix();
}

export function createBlackberryRescue(scene: Scene, touchdown: Vector3) {
  const { bramble, fruit, dropped } = blackberryArt();
  bramble.position.copy(touchdown).add(new Vector3(-0.21, -0.12, -0.48));
  bramble.rotation.y = -0.12;
  bramble.visible = false;
  scene.add(bramble);
  const pickup = createTerrainRescue(scene, touchdown, true, "forest");
  let source:
    { acting: ReturnType<typeof apexActing>; stain: ReturnType<typeof stainActor> } | undefined;
  const scratch = new Vector3();
  const hand = new Vector3();

  function nibble(t: number, gopher: GopherModel): void {
    const beat = blackberryBeat(t);
    source ??= { acting: apexActing(gopher.root), stain: stainActor(gopher) };
    const p = gopher.root.position;
    p.lerp(
      scratch.copy(touchdown).add(hand.set(0.03, 0.03 + 0.24 * (1 - beat.emerge), 0.24)),
      beat.emerge,
    );
    gopher.root.rotation.set(
      0.31 * (1 - beat.emerge),
      -0.21 - 0.33 * beat.reach,
      0.2 * (1 - beat.emerge),
    );
    gopher.pose(
      "Idle",
      0.22 + 0.1 * Math.sin(t * 4.7),
      undefined,
      Math.max(0, 1 - Math.abs(t - 3.29) / 0.09),
    );
    source.acting.mouth(beat.bite * (0.21 + 0.06 * Math.sin(t * 32)));
    source.acting.mouthPoint(hand);
    hand.x += -0.54 * (1 - beat.reach);
    hand.y += -0.2 * (1 - beat.reach);
    source.acting.right(hand, beat.reach * 0.82);
    source.acting.left(hand.clone().add(scratch.set(-0.1, -0.03, 0)), beat.reach * 0.51);
    fruit.visible = t >= 1.3 && t < 3.38;
    fruit.position.copy(bramble.worldToLocal(hand));
    fruit.scale.setScalar(0.87 * (1 - fade(2.96, 3.38, t)));
  }

  return {
    duration: blackberryRescueDuration,
    update(t: number, gopher: GopherModel, camera: PerspectiveCamera): void {
      bramble.visible = t > 0;
      if (!bramble.visible) return;
      for (const [index, berry] of dropped.entries())
        berry.position.y =
          0.095 +
          0.22 *
            Math.sin((index + 1) * 0.85) *
            Math.sin(Math.PI * fade(0.15 + index * 0.05, 0.74, t));
      if (t < pickupDelay + 1.15) {
        nibble(t, gopher);
        drawForestCamera(camera, touchdown, t);
      } else fruit.visible = false;
      source?.stain.draw(blackberryBeat(t).stained);
      if (t >= pickupDelay) pickup?.update(t - pickupDelay, gopher, camera);
    },
    dispose(): void {
      pickup?.dispose?.();
      source?.stain.dispose();
      bramble.removeFromParent();
      disposeTurntableArt(bramble);
    },
  };
}
