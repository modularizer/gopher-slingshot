/** Reviewed pickup timing applied to the real reusable stock game scenery and rig. */
import type { Group, PerspectiveCamera, Scene, Vector3 } from "three";
export interface WhaleSurface {
  update(t: number, visible: boolean, camera: PerspectiveCamera, rider: Vector3): void;
  dispose(): void;
}
export interface WhalePickup {
  root: Group;
  cradle: Group;
  pose(t: number, depth: number): void;
}
export function stockSurface(scene: Scene): Promise<WhaleSurface>;
export function stockPickup(scene: Scene): WhalePickup;
