/** Recovered approved timing and actual rig pose sequence for the anthill scene. */
import {
  BufferGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Material,
  Mesh,
  type Object3D,
  type PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
} from "three";
import { contactShadow } from "../../../gopher/dioramaFloor";
import type { GopherModel } from "../../../gopher/gopherModel";
import { borrowLandingActor } from "../borrowLandingActor";
import { landingPhotoSurface } from "../../../gopher/landingPhotoSurface";
import { wildLandingBackdrop } from "../../../gopher/wildLandingBackdrop";
import { makeAntScene } from "./anthillArt";

const duration = 6.55;
export const tapBeats = [
  1.82, 2.04, 2.38, 2.54, 2.72, 2.98, 3.11, 3.24, 3.43, 3.6, 3.74, 3.91, 4.08, 4.27, 4.54, 4.69,
  4.92, 5.17,
];
function fade(a: number, b: number, t: number): number {
  const k = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return k * k * (3 - 2 * k);
}
interface Limb {
  joint: Object3D;
  reset(): void;
  save(): void;
}
function saveLimb(root: Group, name: string): Limb | undefined {
  const joint = root.getObjectByName(name) ?? root.getObjectByName(name.replaceAll(".", ""));
  if (!joint) return;
  const rest = joint.quaternion.clone();
  return {
    joint,
    reset() {
      joint.quaternion.copy(rest);
    },
    save() {
      rest.copy(joint.quaternion);
    },
  };
}
function activeTaps(t: number): [number, number] {
  const step: [number, number] = [0, 0];
  for (const [i, on] of tapBeats.entries()) {
    const value = (t - on) / 0.155;
    if (value >= 0 && value <= 1) step[i % 2] = Math.sin(Math.PI * value);
  }
  return step;
}
function footSwing(feet: Array<Limb | undefined>, left: number, right: number): void {
  feet[0]?.joint.rotateX(-0.47 * left);
  feet[1]?.joint.rotateX(-0.47 * right);
}
function armSwing(
  arms: Array<Limb | undefined>,
  routine: number,
  left: number,
  right: number,
): void {
  arms[0]?.joint.rotateZ(-0.19 * routine + 0.29 * right);
  arms[1]?.joint.rotateZ(0.19 * routine - 0.29 * left);
}
function lookDown(head: Limb | undefined, glance: number): void {
  head?.joint.rotateY(-0.24 * glance);
  head?.joint.rotateX(0.16 * glance);
}
function dancer(gopher: GopherModel) {
  const feet = [saveLimb(gopher.root, "Leg.L"), saveLimb(gopher.root, "Leg.R")];
  const arms = [saveLimb(gopher.root, "UpperArm.L"), saveLimb(gopher.root, "UpperArm.R")];
  const head = saveLimb(gopher.root, "Head");
  const limbs = [...feet, ...arms, head];
  return (t: number): void => {
    for (const limb of limbs) limb?.reset();
    const fall = 1 - fade(0.04, 0.72, t);
    const routine = fade(1.66, 2.39, t) * (1 - fade(5.1, 5.58, t));
    const flee = fade(5.28, 6.16, t);
    const glance = fade(0.84, 1.26, t) * (1 - fade(1.38, 1.83, t));
    const roll = Math.sin(routine * 3.9 * t) * 0.13 * routine;
    const [left, right] = activeTaps(t);
    gopher.root.position.set(
      -0.36 + 0.39 * (1 - fall) + 0.14 * roll + 1.01 * flee,
      0.027 + 1.64 * fall + 0.046 * Math.max(left, right) + 0.19 * Math.sin(flee * Math.PI),
      0.38 - 0.04 * fall + 0.61 * flee,
    );
    gopher.root.rotation.set(
      0.65 * fall + 0.11 * glance - 0.07 * flee,
      0.37 * fall - 0.37 * glance + 0.55 * flee + 0.5 * roll,
      1.25 * fall + roll,
    );
    gopher.pose(
      t < 0.67 ? "Tumble" : "Idle",
      t < 0.67 ? fade(0, 0.72, t) * 0.82 : 0.33 + Math.sin(t * 3) * 0.09,
    );
    for (const limb of limbs) limb?.save();
    footSwing(feet, left, right);
    armSwing(arms, routine, left, right);
    lookDown(head, glance);
  };
}
function clean(scene: Scene): void {
  const assets = new Set<{ dispose(): void }>();
  scene.traverse((item) => {
    if (!(item instanceof Mesh)) return;
    const shape: unknown = item.geometry;
    const paint: unknown = item.material;
    if (shape instanceof BufferGeometry) assets.add(shape);
    if (paint instanceof Material) assets.add(paint);
  });
  for (const asset of assets) asset.dispose();
}
/** Prepare the approved scene lazily; the active gopher is borrowed only on the first frame. */
export async function createAnthillLanding(gopher: GopherModel) {
  const forest = await new TextureLoader().loadAsync(wildLandingBackdrop("forest").href);
  forest.colorSpace = SRGBColorSpace;
  const scene = new Scene();
  const actor = borrowLandingActor(gopher);
  const key = new DirectionalLight(0xffdbac, 2.33);
  key.position.set(-3, 4.8, 3.2);
  const rim = new DirectionalLight(0xffd9af, 1.55);
  rim.position.set(3, 3, -3);
  scene.add(key, rim, new HemisphereLight(0xfff1da, 0x594838, 1.36));
  const props = new Group(),
    shadow = new Group();
  scene.add(props, shadow);
  const cast = contactShadow(shadow);
  const ants = makeAntScene(props),
    dance = dancer(gopher);
  const panorama = landingPhotoSurface(forest, 0, 1.74);
  const anchor = { point: new Vector3(), rotationY: 0 };
  return {
    duration,
    scene,
    update(t: number, camera: PerspectiveCamera): void {
      actor.mount(scene);
      dance(t);
      ants(t);
      shadow.position.set(gopher.root.position.x, 0, gopher.root.position.z);
      shadow.scale.setScalar(0.64);
      const lean = fade(0.46, 1.81, t),
        along = fade(4.94, 6.36, t);
      camera.position.set(
        1.46 - 1.12 * lean + 0.45 * along,
        1.72 - 0.41 * lean,
        4.15 - 0.98 * lean + 0.31 * along,
      );
      camera.lookAt(-0.21 + 0.47 * along, 0.71 - 0.18 * lean, 0.39);
      panorama.paint(scene, camera, 1, gopher.root.position, anchor);
      // Preserve the approved camera in landscape; fit both actors on tall devices.
      const portraitRoom = Math.max(0, 1.04 - camera.aspect);
      camera.fov = 38 + portraitRoom * 20;
      camera.near = 0.05;
      camera.far = 118;
      camera.updateProjectionMatrix();
    },
    dispose(): void {
      panorama.dispose();
      forest.dispose();
      cast();
      actor.dispose();
      clean(scene);
    },
  };
}
