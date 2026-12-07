/** Own the scenery and resources used by launch and cutaway cameras. */
import { Mesh, Scene, type Group, type Object3D } from "three";
import type { StageInput, StageView } from "./gopherStage";
import { prepareStage } from "./stageEnvironment";

function isMesh(node: Object3D): node is Mesh {
  return node instanceof Mesh;
}
function disposeProps(scene: Scene): void {
  scene.traverse((node) => {
    if (!isMesh(node)) return;
    node.geometry.dispose();
    if (Array.isArray(node.material))
      node.material.forEach((material) => {
        material.dispose();
      });
    else node.material.dispose();
  });
}
export function stageScenes(initial: StageInput, props: Group, view?: StageView) {
  const tunnel = initial.presentation?.mode === "tunnel";
  const scene = new Scene();
  const environment = prepareStage(
    scene,
    tunnel,
    initial.scenery,
    view?.asset,
    initial.photo,
    initial.bare === true && !tunnel,
    // The local diorama is ready independently of photos, including in live aiming.
    true,
  );
  const cutaway = view ? new Scene() : scene;
  const cutawayEnvironment = view
    ? prepareStage(cutaway, true, initial.scenery, view.asset)
    : undefined;
  scene.add(props);
  return {
    ready: Promise.all([environment.ready, cutawayEnvironment?.ready]),
    grounded: () => scene.userData.photoGround === true,
    show(tunneling: boolean): Scene {
      const display = tunneling ? cutaway : scene;
      if (props.parent !== display) display.add(props);
      return display;
    },
    dispose(): void {
      environment.dispose();
      cutawayEnvironment?.dispose();
      if (cutaway !== scene) disposeProps(cutaway);
      disposeProps(scene);
    },
  };
}
