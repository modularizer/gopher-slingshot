/** Shared mouse, touch and keyboard-accessible camera for launch and rig inspection. */
import { type PerspectiveCamera, Vector3 } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

export interface CameraActions {
  reset(): void;
  zoom(factor: number): void;
}

export function connectViewerCamera(
  camera: PerspectiveCamera,
  canvas: HTMLCanvasElement,
  rig: boolean,
  actions: (camera: CameraActions) => void,
) {
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.enablePan = true;
  controls.maxDistance = rig ? 8 : 16;
  controls.minDistance = rig ? 0.38 : 0.7;
  controls.maxPolarAngle = rig ? Math.PI - 0.03 : Math.PI * 0.53;
  controls.zoomToCursor = true;
  controls.listenToKeyEvents(canvas);
  const offset = new Vector3();
  const followed = new Vector3();
  const delta = new Vector3();
  const reset = (): void => {
    if (rig) {
      camera.position.set(1.18, 0.8, 1.84);
      controls.target.set(0, 0.48, 0);
    } else {
      // Keep the side view of the sling's travel, but look across the scene from near eye level.
      camera.fov = 47;
      camera.updateProjectionMatrix();
      camera.position.set(4.9, 1.35, 2.35);
      controls.target.set(0, 1.14, 0.45);
    }
    controls.update();
    controls.saveState();
  };
  reset();
  actions({
    reset: () => {
      controls.reset();
      camera.position.add(followed);
      controls.target.add(followed);
      controls.update();
    },
    zoom(factor) {
      offset.copy(camera.position).sub(controls.target);
      offset.setLength(
        Math.min(controls.maxDistance, Math.max(controls.minDistance, offset.length() * factor)),
      );
      camera.position.copy(controls.target).add(offset);
      controls.update();
    },
  });
  return Object.assign(controls, {
    follow(travel: Vector3): void {
      delta.copy(travel).sub(followed);
      camera.position.add(delta);
      controls.target.add(delta);
      followed.copy(travel);
    },
  });
}
