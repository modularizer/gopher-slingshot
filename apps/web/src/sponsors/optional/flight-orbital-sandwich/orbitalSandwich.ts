/** Jerry's toast comes apart in zero gravity, and a stray tomato nearly becomes a nose. */
import { BoxGeometry, ExtrudeGeometry, Group, Mesh, Shape, Vector3 } from "three";
import { fade } from "../../../gopher/cinematicFlight";
import { apexActing } from "../../apex/apexActing";
import type { AirActFactory } from "../../air/airAct";
import { disposeAirProp, ellipse, paint } from "../../air/airProps";

function toastGeometry(inset: number, thickness: number): ExtrudeGeometry {
  const w = 0.185 - inset,
    low = -0.155 + inset,
    top = 0.15 - inset;
  const outline = new Shape();
  outline.moveTo(-w * 0.78, low);
  outline.quadraticCurveTo(-w, low, -w, low + 0.034);
  outline.lineTo(-w, top * 0.63);
  outline.bezierCurveTo(-w * 1.31, top * 1.12, -w * 0.5, top, 0, top * 0.88);
  outline.bezierCurveTo(w * 0.5, top, w * 1.31, top * 1.12, w, top * 0.63);
  outline.lineTo(w, low + 0.034);
  outline.quadraticCurveTo(w, low, w * 0.78, low);
  outline.closePath();
  return new ExtrudeGeometry(outline, {
    depth: thickness,
    bevelEnabled: true,
    bevelSize: 0.007,
    bevelThickness: 0.005,
    bevelSegments: 2,
    curveSegments: 12,
  });
}

function toast(seeded: boolean): Group {
  const slice = new Group();
  const crust = new Mesh(toastGeometry(0, 0.025), paint(0xb86133));
  const crumb = new Mesh(toastGeometry(0.009, 0.002), paint(0xffedc7));
  crumb.position.z = 0.026;
  slice.add(crust, crumb);
  if (seeded) {
    const grain = paint(0xc7995a),
      bran = paint(0xf5d394);
    for (let i = 0; i < 17; ++i) {
      const angle = i * 2.39996,
        r = Math.sqrt(i / 19);
      const seed = ellipse(
        slice,
        i % 3 ? grain : bran,
        Math.cos(angle) * r * 0.142,
        Math.sin(angle) * r * 0.11,
        0.034,
        0.004,
        0.009,
        0.0025,
        8,
      );
      seed.rotation.z = angle;
    }
  }
  return slice;
}

function lettuce(): Group {
  const leaf = new Group();
  const pale = paint(0xc8da91),
    dark = paint(0x83b456);
  for (let i = 0; i < 11; ++i) {
    const angle = (i * Math.PI * 2) / 11;
    const r = 0.079 + 0.009 * Math.cos(i * 2);
    const lobe = ellipse(
      leaf,
      i % 3 ? pale : dark,
      r * Math.cos(angle),
      r * Math.sin(angle),
      0,
      0.064,
      0.042,
      0.009,
      12,
    );
    lobe.rotation.z = angle;
  }
  ellipse(leaf, dark, 0, 0, -0.004, 0.096, 0.088, 0.009);
  return leaf;
}

function tomato(): Group {
  const slice = new Group();
  ellipse(slice, paint(0xad261b, 0.38), 0, 0, 0, 0.08, 0.078, 0.01);
  ellipse(slice, paint(0xf85832, 0.28), 0, 0, 0.006, 0.074, 0.071, 0.008);
  const flesh = paint(0xffa24f, 0.36),
    seed = paint(0xffdb91, 0.4);
  for (let i = 0; i < 6; ++i) {
    const a = (i * Math.PI) / 3;
    const lobe = ellipse(
      slice,
      flesh,
      Math.cos(a) * 0.041,
      Math.sin(a) * 0.041,
      0.015,
      0.02,
      0.012,
      0.002,
      10,
    );
    lobe.rotation.z = a;
    for (const d of [-0.18, 0.18])
      ellipse(
        slice,
        seed,
        Math.cos(a + d) * 0.045,
        Math.sin(a + d) * 0.045,
        0.017,
        0.003,
        0.002,
        0.002,
        7,
      );
  }
  return slice;
}

function cheddar(): Group {
  const slice = new Group();
  const cheese = new Mesh(new BoxGeometry(0.27, 0.23, 0.012), paint(0xeac35d));
  slice.add(cheese);
  const dent = paint(0xb68132);
  for (const [x, y, s] of [
    [-0.075, -0.057, 0.015],
    [0.048, 0.02, 0.021],
    [-0.042, 0.076, 0.009],
  ] as const)
    ellipse(slice, dent, x, y, 0.006, s, s, 0.002, 9);
  return slice;
}

export const createOrbitalSandwich: AirActFactory = (gopher, scene, at) => {
  const props = new Group();
  props.name = "Orbital sandwich · separated food layers";
  const rogue = tomato();
  const held = [toast(false), lettuce(), tomato(), cheddar(), toast(true)];
  props.add(rogue, ...held);
  scene.add(props);
  const rig = apexActing(gopher.root);
  const hold = new Vector3();
  const origin = new Vector3();
  const focus = new Vector3();
  const nose = gopher.root.getObjectByName("Nose") ?? gopher.root.getObjectByName("Head");
  return {
    hide() {
      props.visible = false;
    },
    update(t, camera, weight) {
      const split = fade(0.61, 1.55, t) * (1 - fade(3.25, 4.25, t));
      const reach = fade(3.56, 4.62, t) * (1 - fade(4.66, 5.04, t));
      const hit = fade(4.74, 4.99, t);
      const release = fade(4.28, 4.73, t);
      props.visible = weight > 0.004;
      gopher.pose(
        "Idle",
        0.16 + Math.sin(t * 1.4) * 0.028,
        undefined,
        0.62 * fade(4.9, 5.1, t) * (1 - fade(5.14, 5.37, t)),
      );
      gopher.root.position.copy(at);
      gopher.root.position.y += 0.023 * Math.sin(t * 2.2);
      gopher.root.rotation.set(
        -0.12 * split,
        0.22 * split - 0.07 * hit,
        -0.08 * Math.sin(t * 2.7) * split,
      );
      gopher.root.updateMatrixWorld(true);
      hold.copy(gopher.root.position).add(origin.set(0.02, 0.43, 0.29));
      for (const [i, layer] of held.entries()) {
        const a = t * (1.2 + i * 0.095) + i * 1.55;
        layer.position
          .copy(hold)
          .add(
            origin.set(
              Math.cos(a) * split * (0.3 + i * 0.036),
              Math.sin(a) * split * (0.29 + i * 0.024) + ((i % 3) - 1) * 0.037,
              i * 0.021 + Math.sin(a * 0.8) * split * 0.21,
            ),
          );
        layer.rotation.set(
          (0.36 + Math.sin(a)) * split,
          0.22 + Math.cos(a * 0.6) * split,
          Math.sin(a * 0.72) * 0.74 * split,
        );
        layer.scale.setScalar(weight * (1 - 0.85 * release));
        layer.visible = release < 0.98;
      }
      const eye =
        nose?.getWorldPosition(focus) ??
        focus.copy(gopher.root.position).add(origin.set(0, 0.73, 0.29));
      // The final slice heads for the muzzle, not a generic point in front of the actor.
      eye.y -= nose?.name === "Head" ? 0.036 : 0;
      eye.z += nose?.name === "Head" ? 0.22 : 0.065;
      rogue.position
        .copy(hold)
        .add(origin.set(0.43 - 0.11 * Math.sin(t * 1.5), -0.09 + 0.23 * reach, 0.1));
      rogue.position.lerp(eye, hit);
      rogue.scale.setScalar(0.72 * weight * fade(3.65, 4.18, t) * (1 - fade(5.94, 6.52, t)));
      rogue.rotation.set(0, 0.42 * (1 - hit), 0.8 * t * (1 - hit));
      rig.left(
        origin.copy(hold).add(new Vector3(-0.19, 0.09 + 0.1 * split, 0)),
        (1 - release) * (1 - 0.64 * split),
      );
      rig.right(
        origin
          .copy(hold)
          .add(new Vector3(0.19, 0.09, 0))
          .lerp(rogue.position, reach * 0.92),
        (1 - release) * (1 - 0.6 * split) + 0.45 * reach,
      );
      rig.look(hit > 0.7 ? camera.position : rogue.position, 0.48 * split + 0.35 * reach);
      camera.position.copy(at).add(origin.set(0.07 - 0.15 * split, 0.91, 2.31 - 0.33 * hit));
      camera.lookAt(focus.copy(at).add(origin.set(0, 0.54, 0)));
      camera.fov = 35 + 2 * split;
    },
    dispose() {
      disposeAirProp(props);
    },
  };
};
