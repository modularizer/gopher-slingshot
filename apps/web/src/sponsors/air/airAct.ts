/** Contract for one renderer selected by the replay scheduler, not loaded by the baseline replay. */
import type { PerspectiveCamera, Scene, Vector3 } from "three";
import type { GopherModel } from "../../gopher/gopherModel";

export interface AirAct {
  update(seconds: number, camera: PerspectiveCamera, weight: number): void;
  hide(): void;
  dispose(): void;
}

export type AirActFactory = (gopher: GopherModel, scene: Scene, anchor: Vector3) => AirAct;
