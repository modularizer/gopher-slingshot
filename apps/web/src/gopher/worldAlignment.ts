/** Keep launcher and compass in the local world; the sensor camera can orbit independently. */
import { Vector3, type Group, type Object3D, type PerspectiveCamera, type Scene } from "three";
import type { StageInput } from "./gopherStage";

const upAxis = new Vector3(0, 1, 0);

export function createWorldAlignment(props: Group, camera: PerspectiveCamera, focus: Vector3) {
  let cameraTurn = 0;
  const hidden = new Set<Object3D>();
  /** Over a live camera feed the scenery would hide it: keep only lights, launcher and compass. */
  function seeThrough(scene: Scene, on: boolean): void {
    if (!on) {
      for (const node of hidden) node.visible = true;
      hidden.clear();
      return;
    }
    for (const node of scene.children) {
      const keep = node === props || node.name === "Ground compass" || "isLight" in node;
      if (!keep && node.visible) {
        node.visible = false;
        hidden.add(node);
      }
    }
    scene.background = null;
    scene.fog = null;
  }
  /**
   * Before loading, aim and camera turn together about the pedestal. After loading, the
   * phone's live yaw turns just the camera so the locked rig can be seen from different sides.
   */
  function align(opts: StageInput, manual: boolean): boolean {
    // Manual framing has already turned this same rig (including its trajectory beam).
    if (manual) {
      cameraTurn = props.rotation.y;
      return true;
    }
    const sensor = !opts.presentation && opts.worldHeading !== undefined;
    const heading = sensor ? (opts.worldHeading ?? 0) : 0;
    props.rotation.y = sensor ? (-heading * Math.PI) / 180 : 0;
    cameraTurn = sensor ? (-(opts.cameraHeading ?? heading) * Math.PI) / 180 : 0;
    if (sensor) {
      camera.position.applyAxisAngle(upAxis, cameraTurn);
      focus.applyAxisAngle(upAxis, cameraTurn);
      camera.rotateOnWorldAxis(upAxis, cameraTurn);
      camera.updateMatrixWorld();
    }
    return sensor;
  }
  return {
    arrange(scene: Scene, opts: StageInput, manual: boolean): boolean {
      seeThrough(scene, opts.cameraFeed === true && !opts.presentation);
      return align(opts, manual);
    },
    /** The yaw for the two phone cameras, which need not match the launcher. */
    turn: (): number => cameraTurn,
  };
}
