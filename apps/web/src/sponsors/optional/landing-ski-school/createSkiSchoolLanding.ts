/** Recovered approved Ski School cut: Jerry bails while two penguins belly-slide. */
import {
  BufferGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Material,
  Mesh,
  MeshStandardMaterial,
  type PerspectiveCamera,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
} from "three";
import { contactShadow } from "../../../gopher/dioramaFloor";
import type { GopherModel } from "../../../gopher/gopherModel";
import { borrowLandingActor } from "../borrowLandingActor";
import { landingPhotoSurface } from "../../../gopher/landingPhotoSurface";
import { wildLandingBackdrop } from "../../../gopher/wildLandingBackdrop";
import { makePenguin, makeSkis } from "./penguinArt";
const duration = 6.7;
function fade(a: number, b: number, t: number): number {
  const k = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return k * k * (3 - 2 * k);
}
function rider(gopher: GopherModel, t: number): void {
  const descent = 1 - fade(0.05, 0.71, t),
    run = fade(1.52, 5.88, t);
  const wobble = Math.sin((t - 1.4) * 8) * fade(1.52, 2.12, t) * (1 - fade(4.91, 5.94, t));
  const bail = fade(5.15, 5.57, t),
    air = Math.sin(bail * Math.PI);
  gopher.root.position.set(
    -0.75 + 1.48 * run + 0.23 * wobble + 0.32 * bail,
    1.75 * descent + 0.053 + 0.34 * air - 0.047 * bail,
    1.05 * run - 0.24 * descent,
  );
  gopher.root.rotation.set(
    0.44 * descent - 1.18 * bail,
    0.17 + 0.43 * wobble,
    0.88 * descent + 0.19 * wobble - 0.55 * bail,
  );
  const squint = t > 4.23 && t < 4.52 ? (t - 4.23) / 0.29 : undefined;
  if (t < 0.69) gopher.pose("Tumble", fade(0, 0.78, t) * 0.68);
  else if (t > 5.18) gopher.pose("Cannonball", 0.18 + 0.28 * fade(5.18, 5.56, t));
  else
    gopher.pose(
      "Idle",
      0.2 + 0.14 * Math.sin(t * 5),
      {
        clip: t < 1.45 ? "Land" : "Wave",
        progress: t < 1.45 ? fade(0.62, 1.32, t) : 0.32 + 0.1 * Math.sin(t * 4.5),
        weight: Math.max(1 - fade(0.69, 1.48, t), 0.79 * fade(1.52, 2.2, t)),
      },
      squint,
    );
}
function slide(penguin: ReturnType<typeof makePenguin>, t: number): void {
  const approach = fade(0.64, 2.23, t),
    dive = fade(2.77, 3.18, t),
    along = fade(3.01, 6.67, t),
    look = fade(1.68, 2.62, t);
  const check = fade(5.54, 5.97, t);
  const bob = 0.021 * Math.sin(t * 26) * (1 - dive) * fade(0.65, 0.97, t);
  penguin.pivot.position.set(1.82 - 0.78 * approach - 2.1 * along, 0.015 + bob, 0.1 + 1.6 * along);
  penguin.pivot.rotation.y = -0.8 + look * 0.49 - along * 0.56 + check * 1.09;
  penguin.body.rotation.x = 0.99 * dive * (1 - check);
  penguin.body.position.y = 0.012 + 0.102 * dive * (1 - check);
  penguin.tail.rotation.z = 0.43 + 0.33 * Math.sin(t * 15) * dive;
  for (const [i, flipper] of penguin.flippers.entries()) {
    const sign = i === 0 ? -1 : 1,
      boast = fade(1.73, 2.04, t) * (1 - fade(2.45, 2.9, t));
    flipper.rotation.z = sign * (0.43 + 0.9 * dive + 0.78 * boast * Math.sin(t * 17));
  }
}
function snowAge(i: number, t: number): number {
  if (i < 16) return (t - 0.65) * 1.3 - i * 0.008;
  if (i >= 34) return (t - 5.49) * 1.54 - (i - 34) * 0.018;
  return t < 3.14 || t > 5.67 ? -1 : (t * 3.7 + i * 0.21) % 1;
}
function powderArt(parent: Group) {
  const shared = new SphereGeometry(1, 12, 8);
  const paint = new MeshStandardMaterial({
    color: 0xe4f4fd,
    roughness: 0.92,
    transparent: true,
  });
  const dots = Array.from({ length: 55 }, () => {
    const mesh = new Mesh(shared, paint.clone());
    parent.add(mesh);
    return mesh;
  });
  return (t: number, from: Vector3, riderPosition: Vector3): void => {
    for (const [i, mesh] of dots.entries()) {
      const burst = i < 16 || i >= 34;
      const origin = i < 16 ? { x: -0.75, z: 0 } : i >= 34 ? riderPosition : from;
      const angle = i * 2.39996323,
        age = snowAge(i, t);
      const spark = age > 0 && age < 1;
      mesh.visible = spark;
      if (!spark) continue;
      const { x, z } = origin;
      mesh.position.set(
        x + Math.sin(angle) * age * (burst ? 1.02 : 0.45),
        0.04 + Math.sin(age * Math.PI) * (burst ? 0.65 : 0.24),
        z + Math.cos(angle) * age * 0.56,
      );
      mesh.scale.setScalar((1 + age) * (0.021 + (i % 4) * 0.01));
      mesh.material.opacity = Math.sin(Math.PI * age) * 0.8;
    }
  };
}
function clean(scene: Scene): void {
  const assets = new Set<{ dispose(): void }>();
  scene.traverse((item) => {
    if (!(item instanceof Mesh)) return;
    const geometry: unknown = item.geometry,
      paint: unknown = item.material;
    if (geometry instanceof BufferGeometry) assets.add(geometry);
    if (paint instanceof Material) assets.add(paint);
  });
  for (const asset of assets) asset.dispose();
}
/** Prepare the approved scene lazily; the active gopher is borrowed only on the first frame. */
export async function createSkiSchoolLanding(gopher: GopherModel) {
  const snow = await new TextureLoader().loadAsync(wildLandingBackdrop("snow").href);
  snow.colorSpace = SRGBColorSpace;
  const scene = new Scene();
  const actor = borrowLandingActor(gopher);
  const sun = new DirectionalLight(0xffecda, 2.48);
  sun.position.set(-3.6, 5.2, 2.3);
  const rim = new DirectionalLight(0xbbdfff, 1.75);
  rim.position.set(2, 2, -3);
  scene.add(sun, rim, new HemisphereLight(0xe7f2ff, 0x9bacc4, 1.65));
  const props = new Group();
  scene.add(props);
  const penguin = makePenguin(props),
    trainee = makePenguin(props);
  trainee.pivot.scale.setScalar(0.72);
  const skis = makeSkis(props),
    puffs = powderArt(props);
  const surface = landingPhotoSurface(snow, 0, 1.74);
  const actorShadow = new Group(),
    penguinShadow = new Group();
  scene.add(actorShadow, penguinShadow);
  const cleanup = [contactShadow(actorShadow), contactShadow(penguinShadow)];
  const anchor = { point: new Vector3(), rotationY: 0 };
  return {
    duration,
    scene,
    update(t: number, camera: PerspectiveCamera): void {
      actor.mount(scene);
      rider(gopher, t);
      slide(penguin, t);
      slide(trainee, Math.max(0, t - 0.46));
      trainee.pivot.position.x += 0.39;
      trainee.pivot.position.z -= 0.53;
      skis.position.copy(gopher.root.position);
      const skate = fade(1.34, 1.85, t),
        loose = fade(5.17, 5.99, t);
      skis.position.y = 0.009 + 0.35 * Math.sin(Math.PI * loose);
      skis.position.z += loose * 0.53;
      skis.position.x -= 0.33 * (1 - skate);
      skis.rotation.set(
        0.11 * fade(4.85, 5.49, t) - 0.39 * Math.sin(Math.PI * loose),
        gopher.root.rotation.y - 0.49 * (1 - skate) + 2.1 * loose,
        0.028 * Math.sin(t * 8) * skate,
      );
      puffs(t, penguin.pivot.position, gopher.root.position);
      actorShadow.position.set(gopher.root.position.x, 0, gopher.root.position.z);
      actorShadow.scale.setScalar(0.64);
      penguinShadow.position.set(penguin.pivot.position.x, 0, penguin.pivot.position.z);
      penguinShadow.scale.setScalar(0.55);
      const close = fade(1.06, 2.41, t),
        track = fade(3.23, 6.55, t);
      camera.position.set(
        1.28 - 0.71 * close - 0.54 * track,
        1.31 + 0.3 * (1 - fade(0, 0.7, t)),
        4.87 - 1.16 * close + 0.71 * track,
      );
      camera.lookAt(0.34 - 0.28 * track, 0.63 + 0.36 * (1 - fade(0, 0.68, t)), 0.15 + 0.66 * track);
      surface.paint(scene, camera, 1, gopher.root.position, anchor);
      // Preserve the approved camera in landscape; fit both actors on tall devices.
      const portraitRoom = Math.max(0, 1.04 - camera.aspect);
      camera.fov = 40 + portraitRoom * 20;
      camera.near = 0.06;
      camera.far = 119;
      camera.updateProjectionMatrix();
    },
    dispose(): void {
      surface.dispose();
      snow.dispose();
      cleanup.forEach((dispose) => {
        dispose();
      });
      actor.dispose();
      clean(scene);
    },
  };
}
