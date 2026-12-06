/** Blend a timed gag into the current rig and existing orbital weather/geography. */
import type { Scene } from "three";
import { Bone, Mesh, PerspectiveCamera, Points, Quaternion, ShaderMaterial, Vector3 } from "three";
import { fade, type CinematicRoute } from "../../gopher/cinematicFlight";
import type { GopherModel } from "../../gopher/gopherModel";
import { APEX_GAG_PLAY_SECONDS, type ApexCameoId } from "./apexGagTiming";
import { createBurrowAct } from "./burrowAct";
import { createFizzAct } from "./fizzAct";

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
  const limb = at.clone().add(new Vector3(0.6, -47, -8));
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
  const at = new Vector3();
  route.sample(route.apex, at, new Vector3());
  const start = route.playbackTime(route.apex);
  const act = id === "fizz" ? createFizzAct(gopher, scene, at) : createBurrowAct(gopher, scene, at);
  const rig = blendRig(gopher);
  const reframe = orbitalFrame(scene, at);
  const cameraCloseup = new PerspectiveCamera();
  act.hide();
  return {
    update(seconds: number, camera: PerspectiveCamera): void {
      const t = seconds - start;
      const weight = fade(0, 0.32, t) * (1 - fade(2.49, APEX_GAG_PLAY_SECONDS, t));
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
