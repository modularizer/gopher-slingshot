/** Approved Yellow Submarine epilogue on the scored replay's renderer and current costume. */
import {
  BufferGeometry,
  InstancedMesh,
  Material,
  Mesh,
  Scene,
  Texture,
  type PerspectiveCamera,
} from "three";
import { replaySound } from "../../../audio/replaySound";
import type { GopherModel } from "../../../gopher/gopherModel";
import { oceanCutSurface } from "../../../gopher/oceanCutSurface";
import { landingGagSeconds } from "../../landingGagPolicy";
import { borrowLandingActor } from "../borrowLandingActor";
import { makeSubmarineFilm } from "./submarineFilm.mjs";

function disposeArt(scene: Scene): void {
  const geometry = new Set<{ dispose(): void }>();
  const material = new Set<Material>();
  const textures = new Set<Texture>();
  scene.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    if (object instanceof InstancedMesh) object.dispose();
    const mesh: unknown = object.geometry;
    if (mesh instanceof BufferGeometry) geometry.add(mesh);
    const materials: unknown = object.material;
    const paints: unknown[] = Array.isArray(materials) ? materials : [materials];
    for (const paint of paints) {
      if (!(paint instanceof Material)) continue;
      material.add(paint);
      if ("map" in paint && paint.map instanceof Texture) textures.add(paint.map);
    }
  });
  for (const mesh of geometry) mesh.dispose();
  for (const paint of material) paint.dispose();
  for (const texture of textures) texture.dispose();
  scene.clear();
}

export async function createSubmarineLanding(gopher: GopherModel) {
  const scene = new Scene();
  scene.name = "yellow-submarine";
  const stock = await oceanCutSurface(scene, "submarine-stock-moving-ocean");
  const actor = borrowLandingActor(gopher);
  const film = makeSubmarineFilm(scene, gopher, stock);
  const water = replaySound("loop_water");
  return {
    scene,
    duration: landingGagSeconds["yellow-submarine"],
    update(t: number, camera: PerspectiveCamera): void {
      actor.mount(scene);
      const surface = film.seek(t, camera);
      if (!water.step(t)) return;
      water.sample(surface ? 0.14 : 0.23, surface ? 3900 : 1300);
      water.at(4.55, "rescue_pickup", { gain: 0.45 });
      water.at(5.77, "surface_gasp", { gain: 0.46 });
      water.at(6.13, "sea_hit", { gain: 0.39 });
    },
    dispose(): void {
      film.dispose();
      actor.dispose();
      water.dispose();
      stock.dispose();
      disposeArt(scene);
    },
  };
}
