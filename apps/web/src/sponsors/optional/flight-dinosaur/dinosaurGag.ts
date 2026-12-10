/** A pterodactyl hitchhike, followed by a prehistoric reception at the actual landing site. */
import { Vector3, type PerspectiveCamera, type Scene } from "three";
import { fade } from "../../../gopher/cinematicFlight";
import type { AirActFactory } from "../../air/airAct";
import { apexActing } from "../../apex/apexActing";
import { spawnDinosaur } from "./dinosaurModels";
import { createDinosaurShadow } from "./dinosaurShadow";
export { warmDinosaurModels } from "./dinosaurModels";

export const createDinosaurFlight: AirActFactory = (gopher, scene, at) => {
  const pteranodon = spawnDinosaur("pteranodon", 1.82, 0);
  const { root } = pteranodon;
  root.name = "Pterodactyl carrying Jerry";
  const body = new Vector3();
  const offset = new Vector3();
  const look = new Vector3();
  const rig = apexActing(gopher.root);
  root.visible = false;
  scene.add(root);

  return {
    hide(): void {
      root.visible = false;
    },
    update(seconds, camera, weight): void {
      const pass = fade(0.25, 1.24, seconds);
      const snag = fade(1.26, 2.45, seconds);
      const letGo = fade(4.76, 5.66, seconds);
      const depart = fade(5.12, 6.85, seconds);
      const carrying = snag * (1 - letGo);
      const sweep = Math.sin((seconds - 2.4) * 1.56) * 0.49 * carrying;
      const wobble = Math.sin(seconds * 10.8 + 0.6);
      body.copy(at).add(offset.set(sweep, carrying * (0.37 + 0.075 * wobble), -0.31 * carrying));
      gopher.pose("Idle", 0.2 + 0.065 * carrying + 0.019 * wobble, undefined, 0.5 * snag, 0.75);
      gopher.root.position.copy(body);
      gopher.root.rotation.set(0.19 * carrying, 0.24 * (1 - snag), sweep * -0.14);
      gopher.root.updateMatrixWorld(true);
      rig.look(
        look.copy(body).add(offset.set(-0.36 * (1 - snag), 1.2, 0.48)),
        0.7 * pass * (1 - letGo),
      );
      rig.mouth(0.11 * carrying);
      rig.left(look.copy(body).add(offset.set(-0.33, 0.37, 0.23)), 0.65 * carrying);
      rig.right(look.copy(body).add(offset.set(0.33, 0.37, 0.23)), 0.65 * carrying);

      root.visible = weight > 0.015 && seconds > 0.16 && depart < 0.998;
      root.position
        .copy(body)
        .add(
          offset.set(
            -2.45 + 1.55 * pass + 0.9 * snag + 2.67 * depart,
            0.96 + 0.26 * snag + 0.67 * depart + 0.042 * wobble,
            -0.12 + 0.21 * pass - 0.22 * snag - 0.82 * depart,
          ),
        );
      root.rotation.set(
        -0.14 * (1 - snag) - 0.2 * depart,
        0.92 * (1 - snag) + 0.12 * carrying + 1.34 * depart,
        -0.13 * sweep,
      );
      pteranodon.pose(wobble * (0.47 - 0.12 * carrying) + 0.07, 0, seconds);

      camera.position
        .copy(at)
        .add(
          offset.set(
            0.16 + 0.51 * sweep,
            1.31 + 0.19 * carrying,
            camera.aspect < 0.68 ? 5.68 : 5.25,
          ),
        );
      camera.lookAt(look.copy(at).add(offset.set(-0.46 * (1 - snag) + sweep * 0.77, 0.88, 0)));
      camera.fov = Math.min(
        68,
        Math.max(44, (2 * Math.atan(2.12 / (5.25 * camera.aspect)) * 180) / Math.PI),
      );
      camera.updateProjectionMatrix();
    },
    dispose(): void {
      pteranodon.dispose();
    },
  };
};

export function createDinosaurLanding(scene: Scene, touchdown: Vector3) {
  const rex = spawnDinosaur("tyrannosaurus-rex", 1.17, 0.795);
  const trike = spawnDinosaur("triceratops", 1.11, 0.656);
  rex.root.name = "Landing tyrannosaur";
  trike.root.name = "Landing triceratops";
  const rexShadow = createDinosaurShadow(1.64, 2.18);
  const trikeShadow = createDinosaurShadow(1.47, 2.12);
  const towardCamera = new Vector3();
  const right = new Vector3();
  const focus = new Vector3();
  const vantage = new Vector3();
  scene.add(rexShadow.mesh, trikeShadow.mesh, rex.root, trike.root);
  rexShadow.mesh.visible = false;
  trikeShadow.mesh.visible = false;
  rex.root.visible = false;
  trike.root.visible = false;
  let framed = false;

  return {
    update(seconds: number, camera: PerspectiveCamera): void {
      const arrive = fade(0.12, 1.42, seconds);
      const follow = fade(0.42, 1.81, seconds);
      rex.root.visible = seconds >= 0.04;
      trike.root.visible = seconds >= 0.26;
      rexShadow.update(rex.root.visible, 0.42 * fade(0.04, 0.32, seconds));
      trikeShadow.update(trike.root.visible, 0.38 * fade(0.26, 0.54, seconds));
      if (seconds < 0.04) {
        framed = false;
        return;
      }
      if (!framed) {
        towardCamera.copy(camera.position).sub(touchdown).setY(0);
        if (towardCamera.lengthSq() < 0.0001) towardCamera.set(0, 0, 1);
        towardCamera.normalize();
        right.set(towardCamera.z, 0, -towardCamera.x);
        framed = true;
      }
      rex.root.position
        .copy(touchdown)
        .addScaledVector(right, -3.05 + arrive * 1.75)
        .addScaledVector(towardCamera, -1.03 - 0.48 * arrive);
      trike.root.position
        .copy(touchdown)
        .addScaledVector(right, 2.97 - follow * 1.71)
        .addScaledVector(towardCamera, -0.96 - 0.33 * follow);
      rex.root.position.y += -0.19 + 0.025 * Math.sin(seconds * 13) * (1 - arrive);
      trike.root.position.y += -0.19 + 0.015 * Math.sin(seconds * 15) * (1 - follow);
      const angle = Math.atan2(towardCamera.x, towardCamera.z);
      rex.root.rotation.y = angle + 0.81 - arrive * 0.2;
      trike.root.rotation.y = angle - 0.81 + follow * 0.21;
      rex.pose(seconds * 13, 1 - arrive, seconds);
      trike.pose(seconds * 15, 1 - follow, seconds);
      rexShadow.mesh.position.copy(rex.root.position).y = touchdown.y - 0.179;
      trikeShadow.mesh.position.copy(trike.root.position).y = touchdown.y - 0.179;
      rexShadow.mesh.rotation.z = -rex.root.rotation.y;
      trikeShadow.mesh.rotation.z = -trike.root.rotation.y;

      // Widen only after the scored point of contact. Keep both actors and Jerry in frame.
      const frame = fade(0.17, 1.23, seconds);
      focus.copy(touchdown).y += 0.66;
      vantage
        .copy(towardCamera)
        .multiplyScalar(camera.aspect < 0.8 ? 5.68 + Math.max(0, 0.62 - camera.aspect) * 5 : 4.35)
        .add(focus);
      vantage.y += 0.91;
      camera.position.lerp(vantage, frame * 0.93);
      camera.lookAt(focus);
      camera.fov = Math.max(camera.fov, 47 * frame);
      camera.updateProjectionMatrix();
    },
    dispose(): void {
      rexShadow.dispose();
      trikeShadow.dispose();
      rex.dispose();
      trike.dispose();
    },
  };
}
