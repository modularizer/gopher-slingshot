/** Ocean-only epilogue: approach, lower the buoy, then winch the rider clear of the waves. */
import {
  BoxGeometry,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  RingGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
  type PerspectiveCamera,
  type Scene,
} from "three";
import { fade } from "./cinematicFlight";
import {
  ringStart,
  sandwichDelay,
  rindDelay,
  rindRingStart,
} from "../sponsors/rescue/rescueCameoTiming";
import { optionalReplayGags } from "../sponsors/optionalReplayGags";
import { mountOptionalGag } from "../sponsors/mountOptionalGag";
import type { GopherModel } from "./gopherModel";

export const oceanRescueSeconds = 4.65;
export type OceanCameo = "sandwich" | "rind";
export function oceanRescueDelay(cameo?: OceanCameo): number {
  if (cameo === "sandwich") return sandwichDelay;
  if (cameo === "rind") return rindDelay;
  return 0;
}
export const scoredOceanRescue = (scored: boolean, terrain: string | undefined) =>
  scored && terrain === "ocean";

export function rescueTiming(secondsAfterSplash: number) {
  return {
    entrance: fade(0.42, 1.84, secondsAfterSplash),
    lower: fade(1.36, 2.76, secondsAfterSplash),
    hoist: fade(3, 5.05, secondsAfterSplash),
    clear: fade(4.75, oceanRescueSeconds + 1.38, secondsAfterSplash),
  };
}

type XYZ = [number, number, number];

function piece<G extends BufferGeometry, M extends Material>(
  group: Group,
  geometry: G,
  surface: M,
  position: XYZ,
  scale?: XYZ,
) {
  const mesh = new Mesh(geometry, surface);
  mesh.position.set(...position);
  if (scale) mesh.scale.set(...scale);
  group.add(mesh);
  return mesh;
}

export function createHelicopter(root: Group) {
  const body = new Group();
  root.add(body);
  const orange = new MeshStandardMaterial({ color: 0xef4a20, roughness: 0.4 });
  const cream = new MeshStandardMaterial({ color: 0xffeee1, roughness: 0.48 });
  const blue = new MeshStandardMaterial({
    color: 0x184c62,
    roughness: 0.24,
    metalness: 0.22,
    emissive: 0x143343,
  });
  const steel = new MeshStandardMaterial({ color: 0x202932, metalness: 0.32 });
  const sphere = new SphereGeometry(1, 20, 12);
  const box = new BoxGeometry(1, 1, 1);
  const hull: XYZ = [1.33, 0.62, 0.65];
  const paintLine = 1.87;
  piece(body, new SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, paintLine), orange, [0, 0, 0], hull);
  piece(
    body,
    new SphereGeometry(1, 28, 8, 0, Math.PI * 2, paintLine, Math.PI - paintLine),
    cream,
    [0, 0, 0],
    hull,
  );
  piece(body, sphere, blue, [0.68, 0.12, 0], [0.7, 0.47, 0.58]);
  piece(body, sphere, orange, [-0.44, 0.37, 0], [0.61, 0.37, 0.46]);
  piece(body, sphere, steel, [-0.74, 0.47, 0], [0.28, 0.18, 0.34]);
  piece(body, sphere, steel, [-0.39, 0.012, 0.617], [0.46, 0.34, 0.05]);
  piece(body, sphere, blue, [-0.34, 0.13, 0.658], [0.285, 0.17, 0.023]);
  const tail = piece(body, new CylinderGeometry(0.105, 0.21, 2.1, 9), orange, [-1.93, 0.13, 0]);
  tail.rotation.z = Math.PI * 0.44;
  const fin = piece(body, sphere, orange, [-2.94, 0.45, 0], [0.21, 0.53, 0.085]);
  fin.rotation.z = 0.38;
  piece(body, box, cream, [-2.67, 0.22, 0], [0.41, 0.075, 0.82]);
  for (const z of [-0.57, 0.57]) {
    piece(body, sphere, steel, [0.02, -0.75, z], [1.13, 0.062, 0.065]);
    for (const x of [-0.65, 0.54]) {
      const strut = piece(body, box, steel, [x, -0.55, z * 0.83], [0.075, 0.42, 0.075]);
      strut.rotation.x = Math.sign(z) * 0.41;
    }
    piece(body, box, cream, [-0.95, 0, z * 0.79], [0.14, 0.13, 0.07]);
    piece(body, box, cream, [-0.95, 0, z * 0.85], [0.055, 0.24, 0.07]);
  }
  piece(body, sphere, steel, [-0.48, -0.23, 0.7], [0.15, 0.13, 0.13]);
  piece(body, new CylinderGeometry(0.07, 0.07, 0.33, 9), steel, [-0.33, 0.77, 0]);

  const rotor = new Group();
  rotor.position.set(-0.33, 0.94, 0);
  body.add(rotor);
  const blade = new MeshStandardMaterial({ color: 0x29333e, transparent: true, opacity: 0.75 });
  const tip = new MeshBasicMaterial({ color: 0xffd375, transparent: true, opacity: 0.62 });
  for (let i = 0; i < 4; i++) {
    const arm = new Group();
    arm.rotation.y = (i * Math.PI) / 2;
    rotor.add(arm);
    piece(arm, box, blade, [1.37, 0, 0], [2.53, 0.038, 0.16]);
    piece(arm, box, tip, [2.52, 0, 0], [0.19, 0.042, 0.165]);
  }
  const disc = piece(
    body,
    new CircleGeometry(2.65, 40),
    new MeshBasicMaterial({
      color: 0xc8d9e4,
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
      side: DoubleSide,
    }),
    [-0.33, 0.933, 0],
  );
  disc.rotation.x = -Math.PI / 2;
  const tailRotor = new Group();
  tailRotor.position.set(-2.95, 0.47, 0.115);
  body.add(tailRotor);
  piece(tailRotor, box, blade, [0, 0, 0], [0.78, 0.08, 0.045]);
  piece(tailRotor, box, blade, [0, 0, 0], [0.08, 0.78, 0.045]);
  const glow = new MeshBasicMaterial({ color: 0xff3422 });
  const beacon = piece(body, sphere, glow, [-0.76, 0.67, 0], [0.086, 0.075, 0.086]);
  return { body, rotor, tailRotor, beacon };
}

export function createBuoy(root: Group) {
  const ring = new Group();
  root.add(ring);
  const orange = new MeshStandardMaterial({ color: 0xff6b24, emissive: 0x5b210c, roughness: 0.52 });
  const stripe = new MeshStandardMaterial({ color: 0xfdf2e0, roughness: 0.55 });
  const buoy = piece(ring, new TorusGeometry(0.57, 0.106, 12, 36), orange, [0, 0, 0]);
  buoy.rotation.x = -Math.PI / 2;
  for (let i = 0; i < 4; i++) {
    const sash = piece(ring, new TorusGeometry(0.57, 0.109, 12, 6, 0.33), stripe, [0, 0, 0]);
    sash.rotation.set(-Math.PI / 2, 0, (i * Math.PI) / 2);
  }
  return ring;
}

const up = new Vector3(0, 1, 0);

export function createOceanRescue(
  scene: Scene,
  touchdown: Vector3,
  options?: { cameo?: OceanCameo | undefined },
) {
  const root = new Group();
  root.name = "Ocean rescue helicopter and winch";
  root.position.set(touchdown.x, touchdown.y - 0.19, touchdown.z);
  root.visible = false;
  scene.add(root);
  const helicopter = createHelicopter(root);
  const lifeRing = createBuoy(root);
  const requested = options?.cameo;
  const create = requested ? optionalReplayGags[requested].peek() : undefined;
  const sponsor = create ? mountOptionalGag(() => create(root), root) : undefined;
  const cameo = sponsor ? requested : undefined;
  const genuineRingAt = cameo === "sandwich" ? ringStart : rindRingStart;
  const ringClock = (t: number) =>
    sponsor ? Math.min(t, 1.35) + Math.max(0, t - genuineRingAt) : t;
  const cableMaterial = new MeshStandardMaterial({ color: 0xdfe1d5, roughness: 0.76 });
  const cableGeometry = new CylinderGeometry(0.017, 0.017, 1, 6);
  const tether = () => piece(root, cableGeometry, cableMaterial, [0, 0, 0]);
  const mainCable = tether();
  const slings = [tether(), tether()];
  const washMaterial = new MeshBasicMaterial({
    color: 0xc9effe,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    side: DoubleSide,
  });
  const wash = Array.from({ length: 3 }, () => {
    const ripple = piece(root, new RingGeometry(0.94, 1, 42), washMaterial.clone(), [0, 0.045, 0]);
    ripple.rotation.x = -Math.PI / 2;
    return ripple;
  });
  const hook = new Vector3();
  const junction = new Vector3();
  const end = new Vector3();
  const vector = new Vector3();
  const eye = new Vector3();
  const target = new Vector3();
  const fallbackTarget = new Vector3();
  const upright = new Quaternion().setFromAxisAngle(up, -0.26);

  function bridge(cable: Mesh, from: Vector3, to: Vector3) {
    vector.copy(to).sub(from);
    cable.position.copy(from).lerp(to, 0.5);
    cable.scale.y = vector.length();
    cable.quaternion.setFromUnitVectors(up, vector.normalize());
  }

  function updateCamera(camera: PerspectiveCamera, t: number, rider: Vector3) {
    const seaward = fade(-0.82, -0.025, t);
    camera.getWorldDirection(fallbackTarget).multiplyScalar(4.9).add(camera.position);
    eye.copy(rider).add(vector.set(-1, 1.24, 4.8));
    camera.position.lerp(eye, seaward);
    target.copy(rider).add(vector.set(0, 0.33, 0));
    camera.lookAt(target.lerp(fallbackTarget, 1 - seaward));
    const mix = fade(0.45, 1.58, t);
    const climb = fade(2.9, 5.05, ringClock(t));
    const arc = fade(1.65, 5.6, t);
    const portraitRoom = Math.max(0, 0.9 / camera.aspect - 1) * 4.9;
    eye
      .copy(root.position)
      .add(vector.set(-5.4 + arc * 3.0, 2.4 + climb * 1.7, 9.8 + arc * 0.65 + portraitRoom));
    camera.getWorldDirection(fallbackTarget).multiplyScalar(3).add(camera.position);
    target.copy(rider).lerp(root.position, 0.65);
    target.y = root.position.y + 1.9 + climb * 1.55;
    target.z -= 0.32;
    camera.position.lerp(eye, mix);
    camera.lookAt(target.lerp(fallbackTarget, 1 - mix));
    camera.fov += (46 - camera.fov) * mix;
    camera.updateProjectionMatrix();
  }

  function stage(t: number, gopher: GopherModel) {
    root.visible = t >= 0.42;
    if (!root.visible) return;
    const { entrance } = rescueTiming(t);
    const ringTime = ringClock(t);
    const { lower, hoist, clear } = rescueTiming(ringTime);
    const wave = Math.sin(t * 5.9);
    helicopter.body.position.set(
      -9 * (1 - entrance) + 0.49 + 2.2 * clear,
      3.35 + (1 - entrance) * 1.4 + 0.06 * wave + 0.9 * clear,
      -3.3 * (1 - entrance) - 0.67 - 1.25 * clear,
    );
    helicopter.body.rotation.set(
      0.025 * wave,
      0.12 * (1 - entrance) + 0.31 * clear,
      -0.22 * (1 - entrance) + 0.16 * clear,
    );
    helicopter.rotor.rotation.y = t * 29;
    helicopter.tailRotor.rotation.z = t * 45;
    helicopter.beacon.scale.setScalar(0.085 * (0.7 + 0.45 * Math.max(0, Math.sin(t * 13))));

    root.updateMatrixWorld(true);
    hook.set(-0.47, -0.27, 0.72);
    root.worldToLocal(helicopter.body.localToWorld(hook));
    lifeRing.position.copy(hook);
    lifeRing.position.y += -0.31 - (hook.y - 0.32) * lower * (1 - hoist * 0.84);
    lifeRing.position.x += 0.12 * Math.sin(t * 4) * lower * (1 - hoist);
    lifeRing.position.z += 0.09 * wave * lower * (1 - hoist);
    lifeRing.rotation.set((1 - lower) * 0.28 + wave * 0.07, t * 0.28, wave * 0.045);
    lifeRing.visible = sponsor ? t >= genuineRingAt : t > 1.21;
    junction.copy(lifeRing.position);
    junction.y = Math.min(hook.y - 0.02, lifeRing.position.y + 0.47);
    bridge(mainCable, hook, junction);
    mainCable.visible = lifeRing.visible;
    slings.forEach((cable, i) => {
      end.set((i * 2 - 1) * 0.57, 0, 0);
      end.applyEuler(lifeRing.rotation).add(lifeRing.position);
      bridge(cable, junction, end);
      cable.visible = lifeRing.visible;
    });

    wash.forEach((ripple, i) => {
      const cycle = (t * 0.85 + i / 3) % 1;
      ripple.position.x = hook.x;
      ripple.position.z = hook.z;
      ripple.scale.setScalar(0.75 + cycle * 2.15);
      ripple.material.opacity = entrance * (1 - clear) * (1 - cycle) * (sponsor ? 0.095 : 0.39);
    });

    const afloat = fade(0.44, 1.13, t);
    const grab = fade(2.57, 3.03, ringTime);
    gopher.root.position.y += afloat * (0.3 + wave * 0.048);
    gopher.root.position.lerp(
      end
        .copy(root.position)
        .add(lifeRing.position)
        .add(vector.set(0, -0.42, 0)),
      grab,
    );
    gopher.pose("Wave", 0.12 + ((t * 0.68) % 1) * 0.74, {
      clip: "Crash",
      progress: 0.92,
      weight: 1 - afloat,
    });
    gopher.root.quaternion.slerp(upright, afloat);
    const serving = sponsor?.update(t, hook, gopher, mainCable, bridge) ?? false;
    if (serving)
      slings.forEach((cable) => {
        cable.visible = false;
      });
  }
  return {
    duration: oceanRescueSeconds + oceanRescueDelay(cameo),
    update(t: number, gopher: GopherModel, camera: PerspectiveCamera) {
      stage(t, gopher);
      if (t > -0.82) updateCamera(camera, t, gopher.root.position);
      sponsor?.camera(camera, t, gopher);
    },
    dispose(): void {
      sponsor?.dispose();
    },
  };
}
