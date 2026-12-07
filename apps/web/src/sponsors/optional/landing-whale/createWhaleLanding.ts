/** Optional stock-ocean Whale Express, rendered on the existing replay canvas. */
import {
  BufferGeometry,
  InstancedMesh,
  Material,
  Mesh,
  Points,
  Scene,
  type PerspectiveCamera,
} from "three";
import { replaySound } from "../../../audio/replaySound";
import type { GopherModel } from "../../../gopher/gopherModel";
import { landingGagSeconds } from "../../landingGagPolicy";
import { borrowLandingActor } from "../borrowLandingActor";
import { makeWhaleFilm } from "./whaleFilm.mjs";
import { stockPickup, stockSurface } from "./whaleStock.mjs";

function disposeArt(scene: Scene): void {
  const shapes = new Set<{ dispose(): void }>();
  const paints = new Set<Material>();
  scene.traverse((item) => {
    if (!(item instanceof Mesh || item instanceof Points)) return;
    const shape: unknown = item.geometry;
    const paint: unknown = item.material;
    if (shape instanceof BufferGeometry) shapes.add(shape);
    for (const layer of Array.isArray(paint) ? (paint as unknown[]) : [paint])
      if (layer instanceof Material) paints.add(layer);
    if (item instanceof InstancedMesh) item.dispose();
  });
  for (const shape of shapes) shape.dispose();
  for (const paint of paints) paint.dispose();
  scene.clear();
}

function whaleAudio() {
  const water = replaySound("loop_water");
  const rotor = replaySound("loop_rotor");
  return {
    step(seconds: number, wet: boolean): void {
      if (!water.step(seconds)) return;
      water.sample(wet ? 0.21 : 0, 1600);
      rotor.sample(wet ? 0 : 0.17, 3100);
      water.at(3.36, "dive_gasp", { gain: 0.4 });
      water.at(5.59, "surface_gasp", { gain: 0.7 });
      water.at(6.04, "sea_hit", { gain: 0.7 });
      water.at(7.1, "rescue_rope", { gain: 0.62 });
      water.at(8.6, "rescued", { gain: 0.63 });
    },
    dispose(): void {
      water.dispose();
      rotor.dispose();
    },
  };
}

export async function createWhaleLanding(gopher: GopherModel) {
  const scene = new Scene();
  scene.name = "blue-whale-express";
  // Only the selected optional cut prepares its stock pano; do not borrow the live rig yet.
  const sea = await stockSurface(scene);
  const actor = borrowLandingActor(gopher);
  const draw = makeWhaleFilm(scene, gopher, sea, stockPickup(scene));
  const audio = whaleAudio();
  return {
    scene,
    duration: landingGagSeconds["whale-express"],
    update(t: number, camera: PerspectiveCamera): void {
      actor.mount(scene);
      audio.step(t, draw(t, camera));
    },
    dispose(): void {
      actor.dispose();
      audio.dispose();
      sea.dispose();
      disposeArt(scene);
    },
  };
}
