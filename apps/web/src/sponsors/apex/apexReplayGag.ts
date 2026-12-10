/** Blend a timed gag into the current rig and existing orbital weather/geography. */
import type { Scene } from "three";
import { Bone, Mesh, PerspectiveCamera, Points, Quaternion, ShaderMaterial, Vector3 } from "three";
import { fade, type CinematicRoute } from "../../gopher/cinematicFlight";
import type { GopherModel } from "../../gopher/gopherModel";
import { createPocketMap } from "./pocketMap";
import {
  airGagAnchor,
  airGagPlaySeconds,
  daylightCameo,
  pocketMapCameo,
  type ApexCameoId,
} from "./apexGagTiming";
import { optionalReplayGags } from "../optionalReplayGags";
import { mountOptionalGag } from "../mountOptionalGag";

function blendRig(gopher: GopherModel) {
  const collection = [
    { node: gopher.root as Bone | GopherModel["root"], p: new Vector3(), q: new Quaternion() },
  ];
  gopher.root.traverse((node) => {
    if (node instanceof Bone) collection.push({ node, p: new Vector3(), q: new Quaternion() });
  });
  return {
    keep(): void {
      for (const { node, p, q } of collection) {
        p.copy(node.position);
        q.copy(node.quaternion);
      }
    },
    apply(weight: number): void {
      for (const { node, p, q } of collection) {
        node.position.lerp(p, 1 - weight);
        node.quaternion.slerp(q, 1 - weight);
      }
      gopher.root.updateMatrixWorld(true);
    },
  };
}

function orbitalFrame(scene: Scene, at: Vector3) {
  const earth = scene.children.find(
    (node) =>
      node instanceof Mesh &&
      node.material instanceof ShaderMaterial &&
      "relief" in node.material.uniforms,
  );
  const stars = scene.children.find((node) => node instanceof Points && node.renderOrder === -70);
  const originalOrder = earth?.renderOrder ?? -71;
  const limb = at.clone().add(new Vector3(0.6, -35.5, -11));
  return (weight: number): void => {
    if (earth) {
      earth.position.lerp(limb, weight);
      earth.renderOrder = weight > 0.05 ? -69 : originalOrder;
    }
    if (stars) stars.rotation.x = -0.91 * weight;
  };
}

export function mountReplayGag(
  id: ApexCameoId,
  gopher: GopherModel,
  scene: Scene,
  route: CinematicRoute,
) {
  const create = id === pocketMapCameo ? createPocketMap : optionalReplayGags[id].peek();
  if (!create) return;
  const at = new Vector3();
  const anchor = airGagAnchor(route, id);
  route.sample(anchor, at, new Vector3());
  const start = route.playbackTime(anchor);
  const play = airGagPlaySeconds(id);
  const daylight = daylightCameo(id);
  const act = mountOptionalGag(() => create(gopher, scene, at), scene);
  if (!act) return;
  const rig = blendRig(gopher);
  const reframe = daylight ? () => {} : orbitalFrame(scene, at);
  const cameraCloseup = new PerspectiveCamera();
  act.hide();
  return {
    daylightAt(seconds: number): boolean {
      return daylight && seconds > start + 0.03 && seconds < start + play - 0.04;
    },
    update(seconds: number, camera: PerspectiveCamera): void {
      const t = seconds - start;
      const weight = fade(0, 0.32, t) * (1 - fade(play - 0.37, play, t));
      if (weight < 0.001) {
        act.hide();
        reframe(0);
        return;
      }
      cameraCloseup.copy(camera);
      rig.keep();
      act.update(t, cameraCloseup, weight);
      rig.apply(weight);
      camera.position.lerp(cameraCloseup.position, weight);
      camera.quaternion.slerp(cameraCloseup.quaternion, weight);
      camera.fov += (cameraCloseup.fov - camera.fov) * weight;
      camera.updateProjectionMatrix();
      reframe(weight);
    },
    dispose(): void {
      act.dispose();
    },
  };
}
