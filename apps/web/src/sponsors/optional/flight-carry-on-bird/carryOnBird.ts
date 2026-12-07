/** A bluebird perches, taps the real fitted eyeglasses twice, and flaps away. */
import { Box3, ConeGeometry, Group, Mesh, Vector3 } from "three";
import { fade } from "../../../gopher/cinematicFlight";
import { attachObserverGlasses } from "../../../gopher/observerGlasses";
import type { AirActFactory } from "../../air/airAct";
import { disposeAirProp, ellipse, paint } from "../../air/airProps";
import { apexActing } from "../../apex/apexActing";

function makeBird() {
  const body = new Group();
  body.name = "Carry-on bluebird";
  const head = new Group(),
    left = new Group(),
    right = new Group();
  const blue = paint(0x328abd, 0.72);
  const dark = paint(0x155783, 0.71);
  const neck = paint(0x3b9bca, 0.8);
  const belly = paint(0xe1eeed);
  const ink = paint(0x0b2639, 0.25);
  const yellow = paint(0xda953f);
  ellipse(body, blue, 0, 0.123, 0, 0.086, 0.112, 0.078);
  ellipse(body, belly, 0, 0.115, 0.055, 0.067, 0.075, 0.032);
  ellipse(head, neck, 0, 0.059, 0.011, 0.075, 0.067, 0.067);
  ellipse(head, belly, 0, 0.044, 0.049, 0.058, 0.053, 0.037);
  for (const x of [-0.04, 0.04]) {
    ellipse(head, belly, x, 0.066, 0.073, 0.018, 0.023, 0.013);
    ellipse(head, ink, x, 0.065, 0.083, 0.01, 0.014, 0.008);
    ellipse(head, belly, x + 0.003, 0.07, 0.089, 0.003, 0.004, 0.002, 8);
    ellipse(body, yellow, x * 1.1, 0.011, 0.026, 0.014, 0.014, 0.037, 12);
  }
  const beak = new Mesh(new ConeGeometry(0.022, 0.058, 12), yellow);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.041, 0.104);
  head.add(beak);
  head.position.set(0, 0.18, 0.021);
  for (const [side, wing] of [
    [-1, left],
    [1, right],
  ] as const) {
    wing.position.set(side * 0.055, 0.162, -0.009);
    ellipse(wing, blue, side * 0.054, -0.024, 0, 0.074, 0.04, 0.022);
    for (let i = 0; i < 5; ++i) {
      const feather = ellipse(
        wing,
        dark,
        side * (0.115 - i * 0.012),
        -0.032 - i * 0.013,
        -0.011 - i * 0.002,
        0.066 - i * 0.006,
        0.0165,
        0.011,
        10,
      );
      feather.rotation.z = side * (0.12 + i * 0.105);
    }
  }
  for (let i = -1; i <= 1; ++i) {
    const tail = ellipse(body, dark, 0.023 * i, 0.078, -0.087, 0.021, 0.014, 0.073, 12);
    tail.rotation.y = i * 0.28;
    tail.rotation.x = -0.24;
  }
  body.add(head, left, right);
  return { body, head, left, right };
}

export const createCarryOnBird: AirActFactory = (gopher, scene, at) => {
  const bird = makeBird();
  const fly = bird.body;
  const rig = apexActing(gopher.root);
  gopher.root.updateMatrixWorld(true);
  // The actual fitted frames share the head's bone and follow both pecks.
  let glasses: Group | undefined;
  try {
    glasses = attachObserverGlasses(gopher.root);
  } catch {
    /* Non-rigged backup characters cannot wear fitted glasses. */
  }
  const snap = new Vector3(0, 0.7, 0.21);
  if (glasses) {
    glasses.updateWorldMatrix(true, true);
    new Box3().setFromObject(glasses).getCenter(snap);
    glasses.worldToLocal(snap);
    snap.z += 0.09;
    snap.y += 0.15;
  }
  const p = new Vector3();
  const local = new Vector3();
  scene.add(fly);
  return {
    hide() {
      fly.visible = false;
      if (glasses) glasses.visible = false;
    },
    update(t, camera, weight) {
      const arrive = fade(0.42, 1.51, t);
      const leave = fade(3.75, 5.1, t);
      const wingbeat = Math.sin(t * (t < 2 ? 29 : 36));
      const flight = 1 - arrive * (1 - leave);
      const peck = Math.exp(-((t - 2.23) ** 2) / 0.014) + Math.exp(-((t - 2.92) ** 2) / 0.019);
      gopher.pose("Idle", 0.2 + Math.sin(t * 2) * 0.025, undefined, peck * 0.45);
      gopher.root.position.copy(at).add(local.set(0, Math.sin(t * 3) * 0.019, 0));
      gopher.root.rotation.set(-0.09 * peck, 0.25 * (1 - arrive) + 0.07 * leave, -0.105 * peck);
      gopher.root.updateMatrixWorld(true);
      p.copy(snap);
      if (glasses) {
        glasses.visible = weight > 0.05;
        glasses.localToWorld(p);
      } else {
        p.copy(gopher.root.position).add(snap);
      }
      fly.visible = weight > 0.01 && t > 0.42 && leave < 0.997;
      fly.position
        .copy(p)
        .add(
          local.set(
            0.6 * (1 - arrive) - 1.05 * leave,
            0.42 * (1 - arrive) + 0.47 * leave + Math.sin(t * 12) * 0.02 * flight - 0.023 * peck,
            -0.24 * (1 - arrive) + 0.13 * leave,
          ),
        );
      fly.scale.setScalar(weight * 0.8);
      fly.rotation.set(0.19 * peck - 0.24 * flight, 0.1 - 0.9 * leave, -0.22 * flight);
      bird.head.rotation.x = 0.69 * peck;
      bird.left.rotation.z = 0.76 * (1 - flight) + wingbeat * 0.76 * flight;
      bird.right.rotation.z = -0.76 * (1 - flight) - wingbeat * 0.76 * flight;
      rig.look(p.add(local.set(-0.16 * leave, 0.08, 0.04)), 0.36 * arrive * (1 - leave));
      rig.left(p.copy(at).add(local.set(-0.38, 0.4 + 0.16 * peck, 0.18)), peck * 0.75);
      camera.position
        .copy(at)
        .add(local.set(0.09 - 0.11 * arrive, 0.85, 2.45 - 0.47 * arrive + 0.43 * leave));
      camera.lookAt(p.copy(at).add(local.set(0, 0.56 + 0.015 * arrive, 0)));
      camera.fov = 35;
    },
    dispose() {
      disposeAirProp(fly);
      if (glasses) disposeAirProp(glasses);
    },
  };
};
