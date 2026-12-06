/** Optional camera and playback controls for the Studio variant of the gopher stage. */
import type { PerspectiveCamera, Vector3 } from "three";
import type { CinematicAngle, CinematicRoute } from "./cinematicFlight";
import type { StageAsset } from "./stageAssets";

export interface StageView {
  angle?(): CinematicAngle;
  speed?(): number;
  guide?(title: string, opacity: number, veil: string): void;
  flightRoute?(route: CinematicRoute): void;
  asset: StageAsset;
  progress(ratio: number): void;
  connect(
    camera: PerspectiveCamera,
    canvas: HTMLCanvasElement,
    targets: () => { pouch: Vector3; rider: Vector3 | undefined },
  ): {
    update(travel: Vector3): void;
    dispose(): void;
  };
}
