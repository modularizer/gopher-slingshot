/** Typed boundary around the reviewed procedural whale and shot choreography. */
import type { PerspectiveCamera, Scene } from "three";
import type { GopherModel } from "../../../gopher/gopherModel";
import type { WhalePickup, WhaleSurface } from "./whaleStock.mjs";
export function makeWhaleFilm(
  scene: Scene,
  actor: GopherModel,
  sea: WhaleSurface,
  pickup: WhalePickup,
): (seconds: number, camera: PerspectiveCamera) => boolean;
