/** A costumed Jerry banks after a winged Snitch and nearly overshoots the catch. */
import { Group, Vector3, type Object3D } from "three";
import { fade } from "../../../gopher/cinematicFlight";
import { attachObserverGlasses } from "../../../gopher/observerGlasses";
import type { AirActFactory } from "../../air/airAct";
import { disposeAirProp } from "../../air/airProps";
import { apexActing } from "../../apex/apexActing";
import { makeBroom, makeScarf, makeSnitch } from "./broomProps";

function witchGlasses(root: Object3D): Group | undefined {
  try {
    return attachObserverGlasses(root);
  } catch {
    // Costume assets with simplified or hidden eye surfaces can still wear the scarf.
    return undefined;
  }
}

export const createBroomChase: AirActFactory = (gopher, scene, anchor) => {
  const scenery = new Group();
  scenery.name = "Broom chase";
  const ride = new Group();
  const broom = makeBroom();
  const scarf = makeScarf();
  const ball = makeSnitch();
  const glasses = witchGlasses(gopher.root);
  ride.add(broom, scarf.root);
  scenery.add(ride, ball.root);
  scene.add(scenery);
  const rig = apexActing(gopher.root);
  const focus = new Vector3();
  const scratch = new Vector3();
  const grip = new Vector3();
  const xform = new Vector3();
  function hide(): void {
    scenery.visible = false;
    if (glasses) glasses.visible = false;
  }
  hide();
  return {
    hide,
    update(t, camera, weight) {
      if (weight < 0.004) {
        hide();
        return;
      }
      scenery.visible = true;
      if (glasses) glasses.visible = true;
      const chase = fade(0.62, 1.5, t) * (1 - fade(5.73, 6.71, t));
      const reach = fade(4.48, 5.18, t) * (1 - fade(6.04, 6.72, t));
      const grab = fade(5.22, 5.67, t);
      const feint = fade(2.55, 2.88, t) * (1 - fade(3.03, 3.62, t));
      const swerve = Math.sin(t * 2.04 - 0.48);
      gopher.pose("Idle", 0.19 + 0.02 * Math.sin(t * 4), undefined, feint * 0.46, 0.88);
      gopher.root.position
        .copy(anchor)
        .add(
          scratch.set(
            -0.12 + chase * swerve * 0.2,
            chase * 0.14 * Math.cos(t * 3) - 0.09,
            chase * 0.08 * Math.cos(t * 2),
          ),
        );
      gopher.root.rotation.set(
        0.28 + 0.18 * chase,
        0.69 + swerve * chase * 0.28,
        -0.25 * chase * swerve + 0.15 * feint,
      );
      gopher.root.updateMatrixWorld(true);

      ride.position.copy(anchor).lerp(gopher.root.position, weight);
      ride.quaternion.copy(gopher.root.quaternion);
      broom.position.set(0, 0.25, -0.025);
      broom.scale.setScalar(0.5 + weight * 0.5);
      scarf.root.position.set(0.018, 0.57, -0.011);
      scarf.root.scale.setScalar(weight);
      scarf.flutter(t);
      ride.updateMatrixWorld(true);

      ball.root.position
        .copy(anchor)
        .add(
          scratch.set(
            0.49 + 0.14 * Math.sin(t * 2.5) + feint * 0.15,
            0.7 + chase * 0.2 * Math.sin(t * 4) + feint * 0.22,
            0.14 + 0.16 * Math.cos(t * 1.9),
          ),
        );
      grip.set(0.125, 0.42, 0.31);
      gopher.root.localToWorld(grip);
      ball.root.position.lerp(grip, grab);
      ball.root.position.y += grab * 0.063;
      ball.root.position.z += grab * 0.045;
      ball.root.scale.setScalar(weight * (0.73 + 0.27 * fade(0.18, 0.65, t)));
      ball.root.rotation.set(0.14 * Math.sin(t * 9), 0.31 * Math.cos(t * 3), -0.25 * swerve);
      ball.flap(t, grab);

      rig.left(gopher.root.localToWorld(xform.set(-0.095, 0.31, 0.35)), 0.93);
      rig.right(
        gopher.root
          .localToWorld(xform.set(0.095, 0.31, 0.32))
          .lerp(ball.root.position, reach * 0.89),
        0.95,
      );
      rig.look(grab > 0.83 ? camera.position : ball.root.position, 0.54);
      rig.mouth(-0.1 * feint + 0.19 * grab);

      const phone = camera.aspect < 0.85;
      // Track the two moving subjects instead of a fixed point on the route.
      focus.copy(gopher.root.position);
      focus.y += 0.51;
      focus.lerp(ball.root.position, 0.46 * (1 - grab));
      const length = phone ? 5.15 - 0.85 * grab : 3.03 - 0.37 * grab;
      camera.position.copy(focus).add(scratch.set(-1.35 - 0.16 * swerve, 0.23, length));
      camera.lookAt(focus);
      camera.fov = phone ? 45 : 41;
    },
    dispose() {
      disposeAirProp(scenery);
      if (glasses) disposeAirProp(glasses);
    },
  };
};
