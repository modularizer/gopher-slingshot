/** An astronaut thinks Jerry is a window smudge; a squeegee and one flick finish the job. */
import { BoxGeometry, Group, Mesh, Vector3 } from "three";
import { fade } from "../../../gopher/cinematicFlight";
import { warmStarterGopher } from "../../../gopher/gopherModel";
import type { AirActFactory } from "../../air/airAct";
import { loadAirPerformer } from "../../air/airPerformer";
import { disposeAirProp, paint } from "../../air/airProps";
import { apexActing } from "../../apex/apexActing";
import { stationKit } from "./stationKit";

export const warmSpaceWindowWash = (): Promise<void> => warmStarterGopher("astronaut");

function wiperKit(): Group {
  const root = new Group();
  const stick = new Mesh(new BoxGeometry(0.029, 0.199, 0.024), paint(0xecb755));
  const rubber = new Mesh(new BoxGeometry(0.142, 0.029, 0.028), paint(0x738798));
  rubber.position.y = 0.11;
  root.add(stick, rubber);
  return root;
}

export const createSpaceWindowWash: AirActFactory = (gopher, scene, at) => {
  const { hull, slot } = stationKit();
  const perform = loadAirPerformer("astronaut", slot);
  const wiper = wiperKit();
  const setter = new Vector3();
  const target = new Vector3();
  const active = new Vector3();
  const outside = apexActing(gopher.root);
  let inside: ReturnType<typeof apexActing> | undefined;
  scene.add(hull);
  hull.add(wiper);
  return {
    hide() {
      hull.visible = false;
    },
    update(t, camera, weight) {
      const close = fade(0.78, 1.6, t);
      const cling = fade(2.32, 3.28, t);
      const toss = fade(3.34, 4.98, t);
      const drift = fade(4.45, 6.95, t);
      hull.visible = weight > 0.004;
      hull.position.copy(at).add(setter.set(0.48 - 0.36 * close, 0.52 + 0.1 * close, -0.29));
      hull.rotation.set(0.016, 0.53 - 0.54 * close + 0.1 * drift, -0.035 + 0.017 * drift);
      hull.updateMatrixWorld(true);
      const helper = perform.actor();
      const handWave = Math.sin((t - 1.1) * 7.5) * fade(1.15, 1.5, t);
      wiper.position.set(0.19 + handWave * 0.105, 0.22 + Math.cos(t * 7) * 0.105, -0.019);
      wiper.rotation.z = handWave * 0.6 - 0.75 + 0.9 * toss;
      if (helper) {
        helper.pose("Idle", 0.23 + 0.018 * Math.sin(t * 2));
        inside ??= apexActing(helper.root);
        inside.right(wiper.getWorldPosition(active), 0.6);
      }
      gopher.pose("Idle", 0.21 + 0.048 * Math.sin(t * 2), undefined, 0.75 * toss * (1 - drift));
      gopher.root.position.copy(
        hull.localToWorld(
          setter.set(
            -0.79 - 0.9 * drift,
            -0.58 + 0.1 * cling - 0.63 * toss - 0.6 * drift,
            0.48 + 0.44 * toss,
          ),
        ),
      );
      gopher.root.rotation.set(
        -0.19 * cling + 6.0 * toss,
        0.82 * close - 0.29 * toss,
        -0.49 * toss - 0.96 * drift,
      );
      gopher.root.updateMatrixWorld(true);
      outside.look(hull.localToWorld(target.set(0.04, 0.23, 0)), 0.47 * close * (1 - toss));
      outside.mouth(0.36 * toss * (1 - drift));
      camera.position
        .copy(at)
        .add(
          setter.set(-3.2 + 3.06 * close, 2.34 - 1.23 * close, 7.22 - 4.68 * close + 0.44 * drift),
        );
      camera.lookAt(target.copy(at).add(setter.set(0.28 - 0.4 * drift, 0.76 - 0.2 * drift, 0)));
      camera.fov = 43 - 7.7 * close;
    },
    dispose() {
      perform.dispose();
      disposeAirProp(hull);
    },
  };
};
