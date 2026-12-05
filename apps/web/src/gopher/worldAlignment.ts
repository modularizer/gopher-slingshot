/** Sensor aiming: the launcher stays put on screen while the scenery turns around it. */
import { Vector3, type Group, type Object3D, type PerspectiveCamera, type Scene } from "three";
import type { StageInput } from "./gopherStage";

const upAxis = new Vector3(0, 1, 0);

export function createWorldAlignment(props: Group, camera: PerspectiveCamera, focus: Vector3) {
  let worldTurn = 0;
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
   * Turn the launcher and the camera together about the pedestal's axis, so the pedestal never
   * rotates on screen and the scenery sweeps around it as the phone turns. True when the
   * compass should stay fixed in the world.
   */
  function align(opts: StageInput, manual: boolean): boolean {
    // Manual framing has already turned this same rig (including its trajectory beam).
    if (manual) {
      worldTurn = props.rotation.y;
      return true;
    }
    const sensor = !opts.presentation && opts.worldHeading !== undefined;
    const turn = sensor ? (-(opts.worldHeading ?? 0) * Math.PI) / 180 : 0;
    props.rotation.y = turn;
    worldTurn = turn;
    if (sensor) {
      camera.position.applyAxisAngle(upAxis, turn);
      focus.applyAxisAngle(upAxis, turn);
      camera.rotateOnWorldAxis(upAxis, turn);
      camera.updateMatrixWorld();
    }
    return sensor;
  }
  return {
    arrange(scene: Scene, opts: StageInput, manual: boolean): boolean {
      seeThrough(scene, opts.cameraFeed === true && !opts.presentation);
      return align(opts, manual);
    },
    /** The yaw the sensor heading currently turns the world by; zero when not aiming by sensor. */
    turn: (): number => worldTurn,
  };
}
