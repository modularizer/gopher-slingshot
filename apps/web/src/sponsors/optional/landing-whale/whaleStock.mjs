/** Timeline adapter: exact unmodified game helicopter, rotor blades and rescue buoy. */
import * as T from "three";
import { createHelicopter, createBuoy } from "../../../gopher/oceanRescue";
import { foregroundWater } from "../../../gopher/oceanForegroundWater";
import { landingPhotoSurface } from "../../../gopher/landingPhotoSurface";
import { wildLandingBackdrop } from "../../../gopher/wildLandingBackdrop";
import { rotationForNorthU } from "../../../panoramaNorth";

export async function stockSurface(scene) {
  const stock = wildLandingBackdrop("ocean");
  const pano = await new T.TextureLoader().loadAsync(stock.href);
  pano.colorSpace = T.SRGBColorSpace;
  pano.anisotropy = 6;
  const { sea, clock } = foregroundWater(pano);
  sea.name = "whale-stock-moving-ocean";
  scene.add(sea);
  const view = landingPhotoSurface(pano, rotationForNorthU(stock.northU ?? 0.25), 1.8);
  const anchor = { point: new T.Vector3(), rotationY: 0 };
  return {
    update(t, visible, camera, rider) {
      sea.visible = visible;
      if (visible) {
        clock.value = t;
        view.paint(scene, camera, 1, rider, anchor, true);
      } else view.remove();
    },
    dispose() {
      view.dispose();
      pano.dispose();
    },
  };
}

export function stockPickup(scene) {
  const root = new T.Group();
  root.name = "whale-stock-rescue-helicopter";
  scene.add(root);
  const { body, rotor, tailRotor, beacon } = createHelicopter(root);
  const ring = createBuoy(root);
  ring.name = "whale-stock-rescue-ring";
  const cradle = new T.Group();
  cradle.name = "whale-stock-ring-rider-seat";
  root.add(cradle);
  const geometry = new T.CylinderGeometry(0.017, 0.017, 1, 6);
  const cableMaterial = new T.MeshStandardMaterial({ color: 0xdfe1d5, roughness: 0.76 });
  const cables = Array.from({ length: 3 }, () => {
    const wire = new T.Mesh(geometry, cableMaterial);
    root.add(wire);
    return wire;
  });
  const from = new T.Vector3(),
    joint = new T.Vector3(),
    end = new T.Vector3(),
    v = new T.Vector3();
  const up = new T.Vector3(0, 1, 0);
  const link = (mesh, a, b) => {
    mesh.position.copy(a).lerp(b, 0.5);
    v.copy(b).sub(a);
    mesh.scale.y = v.length();
    mesh.quaternion.setFromUnitVectors(up, v.normalize());
  };
  return {
    root,
    cradle,
    pose(t, depth) {
      rotor.rotation.y = t * 29;
      tailRotor.rotation.z = t * 45;
      beacon.scale.setScalar(0.085 * (0.7 + 0.45 * Math.max(0, Math.sin(t * 13))));
      root.updateWorldMatrix(true, true);
      from.set(-0.47, -0.27, 0.72);
      body.localToWorld(from);
      root.worldToLocal(from);
      ring.position.copy(from);
      ring.position.y -= 0.17 + 1.04 * depth;
      ring.position.x += 0.06 * Math.sin(t * 4.8) * depth;
      ring.position.z += 0.048 * Math.sin(t * 6.1) * depth;
      ring.rotation.set(
        0.055 * Math.sin(t * 6.1),
        0.07 * Math.sin(t * 3.0),
        0.064 * Math.cos(t * 5.1),
      );
      joint.copy(ring.position);
      joint.y = Math.min(from.y - 0.019, ring.position.y + 0.48);
      link(cables[0], from, joint);
      for (const n of [-1, 1]) {
        end
          .set(n * 0.57, 0, 0)
          .applyEuler(ring.rotation)
          .add(ring.position);
        link(cables[n === -1 ? 1 : 2], joint, end);
      }
      cradle.position.copy(ring.position);
      cradle.position.y -= 0.46;
    },
  };
}
