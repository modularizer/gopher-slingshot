/** Frank ignores the gopher at his window and pulls the shade; Jerry has to own the moment. */
import { Vector3 } from "three";
import { fade } from "../../../gopher/cinematicFlight";
import { warmStarterGopher } from "../../../gopher/gopherModel";
import type { AirActFactory } from "../../air/airAct";
import { loadAirPerformer } from "../../air/airPerformer";
import { disposeAirProp } from "../../air/airProps";
import { apexActing } from "../../apex/apexActing";
import { airliner } from "./airliner";

export const warmWindowSeat = (): Promise<void> => warmStarterGopher("pilot");

export const createWindowSeat: AirActFactory = (gopher, scene, at) => {
  const { root, slot, shade } = airliner();
  const pilot = loadAirPerformer("pilot", slot);
  const actor = apexActing(gopher.root);
  let pilotRig: ReturnType<typeof apexActing> | undefined;
  const p = new Vector3(),
    q = new Vector3();
  scene.add(root);
  return {
    hide() {
      root.visible = false;
    },
    update(t, camera, weight) {
      const close = fade(0.62, 1.45, t);
      const wave = fade(1.48, 1.98, t) * (1 - fade(2.79, 3.12, t));
      const down = fade(3.17, 4.03, t);
      const embarrassed = fade(4.04, 4.39, t) * (1 - fade(5.42, 6.11, t));
      const away = fade(4.9, 6.22, t);
      root.visible = weight > 0.004;
      root.position.copy(at).add(p.set(1.59 - 1.44 * close, 0.53, -0.09));
      root.rotation.y = 0.49 * (1 - close) - 0.15 * away;
      root.updateMatrixWorld(true);
      shade.visible = down > 0.015;
      // Reveal the shade below the upper frame only; the rest remains behind the fuselage.
      shade.scale.y = Math.max(0.002, down);
      shade.position.y = 0.372 - 0.261 * down;
      const frank = pilot.actor();
      if (frank) {
        frank.pose("Idle", 0.25 + Math.sin(t * 2.1) * 0.016);
        pilotRig ??= apexActing(frank.root);
        pilotRig.right(
          root.localToWorld(q.set(0.045, 0.4 - 0.53 * down, -0.095)),
          fade(2.88, 3.2, t),
        );
      }
      gopher.pose("Idle", 0.24 + 0.025 * Math.sin(t * 2), undefined, embarrassed * 0.35);
      gopher.expressSulk(0.63 * embarrassed);
      gopher.root.position
        .copy(at)
        .add(p.set(-0.5 - 0.07 * close - away * 0.46, -0.21 - away * 0.38, 0.33 + away * 0.45));
      gopher.root.rotation.set(0.1 * away, close * (0.9 - 0.93 * embarrassed), -0.05 * embarrassed);
      gopher.root.updateMatrixWorld(true);
      actor.right(
        q
          .copy(gopher.root.position)
          .add(p.set(0.22, 0.55 + wave * (0.18 + 0.08 * Math.sin(t * 18)), 0.19)),
        wave,
      );
      actor.look(root.localToWorld(q.set(0, 0.18, 0.05)), 0.5 * close * (1 - embarrassed));
      camera.position
        .copy(at)
        .add(p.set(-4.29 + 4.07 * close, 2.45 - 1.41 * close, 8.31 - 5.33 * close + 0.68 * away));
      camera.lookAt(q.copy(at).add(p.set(0.28 - 0.41 * away, 0.54 - 0.1 * close, 0)));
      camera.fov = 44 - 9 * close;
    },
    dispose() {
      pilot.dispose();
      disposeAirProp(root);
    },
  };
};
