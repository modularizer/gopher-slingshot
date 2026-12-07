/** Manual orbit follows shot heading while keeping the rider and launcher in view. */
import { Vector3, type Group, type PerspectiveCamera } from "three";

export interface ManualAim {
  heading: number;
  elevation: number;
  zoom: number;
}

const radians = Math.PI / 180;

export function manualLookDirection(out: Vector3, heading: number, elevation: number): Vector3 {
  const yaw = heading * radians;
  const pitch = Math.max(-89, Math.min(89, elevation)) * radians;
  const level = Math.cos(pitch);
  return out.set(Math.sin(yaw) * level, Math.sin(pitch), -Math.cos(yaw) * level);
}

/** Right of the primary view, level with the scene, even when the aim is steep. */
export function orthogonalSideDirection(out: Vector3, view: Vector3): Vector3 {
  return out.set(-view.z, 0, view.x).normalize();
}

export function createManualAimCamera(
  camera: PerspectiveCamera,
  rig: Group,
  canvas: HTMLCanvasElement,
) {
  const focus = new Vector3();
  const direction = new Vector3();
  const orbit = new Vector3();
  const rider = new Vector3();
  const axis = new Vector3(0, 1, 0);
  const defaultFov = camera.fov;
  let active = false;
  return (aim: ManualAim | undefined, position: Vector3): Vector3 | undefined => {
    if (!aim) {
      if (!active) return;
      active = false;
      rig.rotation.y = 0;
      camera.fov = defaultFov;
      camera.updateProjectionMatrix();
      delete canvas.dataset.manualAim;
      return;
    }
    active = true;
    rig.rotation.y = -aim.heading * radians;
    rider.copy(position);
    rider.y += 0.45;
    rider.applyAxisAngle(axis, rig.rotation.y);
    manualLookDirection(direction, aim.heading, aim.elevation);
    focus.copy(rider).addScaledVector(direction, 0.48);
    focus.y = Math.max(1.24, focus.y);
    // Aiming up must not send the eye under the compass. Keep a generous viewing orbit
    // independent of shot pitch, especially at steep angles and with shorter launchers.
    const viewPitch = Math.max(-40, Math.min(18, -9 + aim.elevation * 0.31));
    const radius = 5.65 * aim.zoom;
    manualLookDirection(orbit, aim.heading, viewPitch);
    camera.position.copy(focus).addScaledVector(orbit, -radius);
    camera.position.y = Math.max(1.45, camera.position.y);
    camera.up.set(0, 1, 0);
    camera.lookAt(focus);
    // Zooming out also widens the field of view, which is what reveals more of the panorama.
    const widen = Math.max(1, aim.zoom);
    const fit = Math.max(1, 0.82 / camera.aspect) * Math.max(1, 3.9 / radius) * widen;
    camera.fov = Math.min(105, (360 / Math.PI) * Math.atan(Math.tan(19 * radians) * fit));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    rider.project(camera);
    canvas.dataset.manualAim = "true";
    canvas.dataset.pullX = ((rider.x + 1) / 2).toFixed(3);
    canvas.dataset.pullY = ((1 - rider.y) / 2).toFixed(3);
    return focus;
  };
}

function cameraHeight(release: boolean, grounded: boolean): number {
  if (grounded) return release ? 1.02 : 0.86;
  return release ? 2.58 : 2.05;
}

/** Default close-up framing for the launch handoff and studio fallback. */
export function frameDefaultCamera(
  camera: PerspectiveCamera,
  release: boolean,
  tunnel: boolean,
  time: number,
  travel: Vector3,
  grounded = false,
): void {
  const follow = release ? Math.max(0, Math.min(1, (time - 0.18) * 0.72)) : 0;
  camera.position.set(
    (release ? 1.92 : 4.26) + follow * (tunnel ? 0.4 : 0.24),
    cameraHeight(release, grounded) + follow * (tunnel ? -1.28 : 0.47),
    (release ? 4.62 : 2.23) - follow * (tunnel ? 0.68 : 0.21),
  );
  camera.position.add(travel);
  camera.lookAt(
    travel.x,
    (release ? 1.27 : 0.88) + follow * (tunnel ? -1.43 : 0.35) + travel.y,
    -follow * 0.48 + travel.z,
  );
}
