/** Typed boundary for the reviewed procedural submarine scene. */
import type { PerspectiveCamera, Scene } from "three";
import type { GopherModel } from "../../../gopher/gopherModel";
import type { oceanCutSurface } from "../../../gopher/oceanCutSurface";

export function makeSubmarineFilm(
  scene: Scene,
  gopher: GopherModel,
  stock: Awaited<ReturnType<typeof oceanCutSurface>>,
): {
  seek(time: number, camera: PerspectiveCamera): boolean;
  dispose(): void;
};
