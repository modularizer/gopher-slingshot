/** Forest backcountry tow and mountain climbing-team rope evacuation. */
import {
  BoxGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
} from "three";
import { fade } from "./cinematicFlight";
import type { RescueAct } from "./terrainRescueKit";

type XYZ = [number, number, number];
const floor = -0.17;
const box = new BoxGeometry(1, 1, 1);
const globe = new SphereGeometry(1, 14, 8);
const cylinder = new CylinderGeometry(1, 1, 1, 10);
const up = new Vector3(0, 1, 0);

const surface = (color: number) => new MeshStandardMaterial({ color, roughness: 0.65 });

function part<G extends BufferGeometry, M extends Material>(
  root: Group,
  geometry: G,
  paint: M,
  position: XYZ,
  dimensions: XYZ,
) {
  const mesh = new Mesh(geometry, paint);
  mesh.position.set(...position);
  mesh.scale.set(...dimensions);
  root.add(mesh);
  return mesh;
}

function rescuer(root: Group, jacket: number, position: XYZ, helmetColor = 0xffd793) {
  const person = new Group();
  person.position.set(...position);
  const fabric = surface(jacket);
  const dark = surface(0x253545);
  const skin = surface(0xc69c68);
  const helmet = surface(helmetColor);
  const trim = surface(0xe6f3d5);
  part(person, globe, fabric, [0, 0.36, 0], [0.218, 0.29, 0.145]);
  part(person, box, trim, [0, 0.369, 0.128], [0.34, 0.055, 0.028]);
  part(person, globe, skin, [0, 0.69, 0.015], [0.14, 0.16, 0.132]);
  part(person, globe, helmet, [0, 0.775, -0.014], [0.162, 0.105, 0.145]);
  part(person, globe, dark, [0, 0.724, 0.091], [0.118, 0.037, 0.067]);
  for (const side of [-1, 1]) {
    part(person, globe, dark, [side * 0.09, 0.12, 0.017], [0.075, 0.17, 0.076]).rotation.z =
      side * 0.23;
    part(person, globe, dark, [side * 0.105, 0.02, 0.06], [0.08, 0.05, 0.125]);
  }
  const arm = part(person, globe, fabric, [-0.215, 0.43, 0.04], [0.068, 0.18, 0.061]);
  arm.rotation.z = -0.62;
  part(person, globe, fabric, [0.215, 0.43, 0.04], [0.068, 0.18, 0.061]).rotation.z = 0.62;
  root.add(person);
  return { person, arm };
}

function litter(root: Group, color: number, ski: boolean) {
  const tray = new Group();
  const base = surface(0x263744);
  const accents = surface(color);
  const pads = surface(0x45546a);
  const reflective = new MeshBasicMaterial({ color: 0xffe0a3 });
  tray.name = ski ? "Forest winched rescue stretcher" : "Mountain rope rescue litter";
  part(tray, box, base, [0, 0.065, 0], [1.54, 0.085, 0.73]);
  part(tray, box, pads, [0, 0.117, 0], [1.38, 0.055, 0.57]);
  for (const side of [-1, 1]) {
    part(tray, box, accents, [0, 0.18, side * 0.38], [1.56, 0.115, 0.061]);
    part(tray, box, reflective, [0.47, 0.176, side * 0.412], [0.23, 0.046, 0.014]);
    part(tray, box, reflective, [-0.47, 0.176, side * 0.412], [0.23, 0.046, 0.014]);
    if (ski) part(tray, globe, base, [0, 0.02, side * 0.27], [0.83, 0.033, 0.068]);
  }
  for (const side of [-1, 1]) part(tray, box, accents, [side * 0.76, 0.176, 0], [0.051, 0.1, 0.76]);
  root.add(tray);
  return tray;
}

function cable(root: Group, width: number, color: number) {
  const line = part(root, cylinder, surface(color), [0, 0, 0], [width, 1, width]);
  const span = new Vector3();
  return (a: Vector3, b: Vector3, visible: boolean) => {
    line.visible = visible;
    if (!visible) return;
    span.copy(b).sub(a);
    line.position.copy(a).lerp(b, 0.5);
    line.scale.y = span.length();
    line.quaternion.setFromUnitVectors(up, span.normalize());
  };
}

function forestVehicle(root: Group) {
  const car = new Group();
  car.name = "Forest ranger rescue ATV";
  const canopy = surface(0x2c5b4b);
  const orange = surface(0xc75a23);
  const chassis = surface(0x282f36);
  const hub = surface(0x6c7b83);
  const glass = surface(0x183b49);
  const lamp = new MeshBasicMaterial({ color: 0xffedb3 });
  const beacon = new MeshBasicMaterial({ color: 0xffa335 });
  part(car, box, chassis, [0, 0.44, 0], [2.36, 0.16, 1.17]);
  part(car, box, orange, [0.67, 0.65, 0], [1.04, 0.37, 1.12]);
  part(car, globe, canopy, [0.72, 0.82, 0], [0.54, 0.183, 0.56]);
  part(car, box, orange, [-0.71, 0.69, 0], [0.87, 0.37, 1.12]);
  part(car, box, chassis, [-0.79, 0.621, 0], [0.73, 0.267, 0.83]);
  part(car, box, chassis, [0.03, 0.71, 0], [0.74, 0.2, 0.91]);
  part(car, box, canopy, [-0.04, 1.59, 0], [0.94, 0.09, 1.08]);
  part(car, box, glass, [0.39, 1.23, 0], [0.035, 0.55, 0.84]).rotation.z = 0.13;
  const beaconLamp = part(car, globe, beacon, [-0.19, 1.68, 0], [0.15, 0.07, 0.15]);
  const wheels: Group[] = [];
  for (const side of [-1, 1]) {
    for (const x of [-0.46, 0.42]) {
      const pillar = part(car, box, chassis, [x, 1.12, side * 0.43], [0.06, 0.85, 0.06]);
      pillar.rotation.z = x * 0.28;
    }
    part(car, globe, lamp, [1.14, 0.735, side * 0.32], [0.04, 0.093, 0.122]);
    part(car, box, lamp, [-0.53, 0.72, side * 0.567], [0.28, 0.05, 0.018]);
    for (const x of [-0.83, 0.86]) {
      const wheel = new Group();
      wheel.position.set(x, 0.31, side * 0.59);
      const tire = part(wheel, cylinder, chassis, [0, 0, 0], [0.31, 0.19, 0.31]);
      tire.rotation.x = Math.PI / 2;
      const rim = part(wheel, cylinder, hub, [0, 0, side * 0.104], [0.133, 0.058, 0.133]);
      rim.rotation.x = Math.PI / 2;
      for (let i = 0; i < 10; i++) {
        const theta = (i * Math.PI) / 5;
        const tread = part(
          wheel,
          box,
          chassis,
          [0.29 * Math.sin(theta), 0.29 * Math.cos(theta), 0],
          [0.1, 0.068, 0.21],
        );
        tread.rotation.z = -theta;
      }
      car.add(wheel);
      wheels.push(wheel);
    }
  }
  const winch = part(car, cylinder, hub, [-1.24, 0.42, 0], [0.11, 0.32, 0.11]);
  winch.rotation.x = Math.PI / 2;
  const driver = rescuer(car, 0xdf6d24, [0.02, 0.64, 0.06], 0xffebc3);
  driver.person.rotation.y = 1.25;
  root.add(car);
  return { car, wheels, beaconLamp };
}

function forestRescue(): RescueAct {
  const root = new Group();
  const { car, wheels, beaconLamp } = forestVehicle(root);
  const sled = litter(root, 0xff8c2d, true);
  const drawTow = cable(root, 0.024, 0xe7bc59);
  const medic = rescuer(root, 0xe57d2a, [0, floor, 0]);
  medic.person.name = "Forest field ranger";
  const from = new Vector3();
  const to = new Vector3();
  const seat = new Vector3();
  return {
    root,
    update(t, rider) {
      const arrive = fade(0.65, 2.07, t);
      const depart = fade(3.55, 6.27, t);
      const deploy = fade(1.38, 2.52, t);
      const load = fade(2.54, 3.25, t);
      const pull = fade(3.27, 4.2, t);
      const ready = t > 0.65;
      car.visible = ready;
      sled.visible = t > 1.24;
      car.position.set(2.65 + 6.95 * (1 - arrive) + 5.65 * depart, floor, -0.69 - depart * 1.12);
      car.rotation.y = 0.12 * depart;
      wheels.forEach((wheel) => {
        wheel.rotation.z = -car.position.x / 0.31;
      });
      beaconLamp.material.color.setHex(Math.floor(t * 7) % 2 ? 0xffdfa4 : 0xff7824);
      sled.position.set(
        1.05 * (1 - deploy) + pull * 0.49 + depart * 5.65,
        floor + 0.035,
        -0.52 * (1 - deploy) - depart * 1.08,
      );
      sled.rotation.y = 0.12 * depart;
      const step = fade(1.51, 2.55, t);
      const returnToCab = fade(3.05, 3.65, t);
      medic.person.visible = t > 1.42 && returnToCab < 0.98;
      medic.person.position.set(
        car.position.x - 1.42 * step + 0.82 * returnToCab - 0.5,
        floor + Math.sin(t * 23) * 0.045 * (1 - step + returnToCab),
        -0.49 + step * 1.01 - returnToCab * 0.94,
      );
      medic.person.rotation.y = -0.8 + returnToCab * 1.6;
      medic.arm.rotation.z = -0.46 - 0.58 * Math.sin(step * Math.PI);
      drawTow(
        from.set(car.position.x - 1.22, floor + 0.42, car.position.z),
        to.copy(sled.position).add(seat.set(0.76, 0.18, 0)),
        sled.visible,
      );
      if (load > 0)
        rider.position.lerp(seat.copy(sled.position).add(from.set(-0.12, 0.14, 0)), load);
    },
  };
}

function climbingRig(root: Group) {
  const rock = surface(0x77736f);
  const gravel = surface(0x8e8271);
  const signal = surface(0xf18230);
  const pole = surface(0x444e5c);
  const steel = surface(0xc3bdae);
  const cliff = new DodecahedronGeometry(1, 0);
  const ledge = new Group();
  ledge.name = "Mountain rescue high anchor ledge";
  root.add(ledge);
  part(ledge, cliff, rock, [3.31, 0.62, -2.49], [1.94, 2.08, 1.1]).rotation.set(0.17, -0.24, -0.19);
  part(ledge, cliff, gravel, [3.88, 1.28, -2.24], [1.31, 1.37, 1.18]).rotation.z = 0.16;
  part(ledge, cliff, rock, [4.17, 0.7, -1.6], [1.03, 1.65, 0.74]).rotation.y = 0.83;
  part(ledge, cliff, gravel, [1.45, -0.02, -1.68], [0.54, 0.27, 0.39]).rotation.z = -0.3;
  part(ledge, box, pole, [3.1, 2.18, -1.7], [1.37, 0.1, 0.92]);
  const anchor = new Vector3(2.92, 3.65, -1.42);
  const mount = new Vector3();
  const direction = new Vector3();
  for (const base of [
    [2.51, 2.24, -1.37],
    [3.73, 2.24, -1.39],
    [3.25, 2.24, -2.1],
  ] as const) {
    mount.set(base[0], base[1], base[2]);
    direction.copy(anchor).sub(mount);
    mount.lerp(anchor, 0.5);
    const beam = part(
      ledge,
      cylinder,
      signal,
      [mount.x, mount.y, mount.z],
      [0.045, direction.length(), 0.045],
    );
    beam.quaternion.setFromUnitVectors(up, direction.normalize());
  }
  const pulley = part(
    ledge,
    new TorusGeometry(0.123, 0.045, 8, 16),
    steel,
    [anchor.x, anchor.y, anchor.z],
    [1, 1, 1],
  );
  part(ledge, cylinder, pole, [3.62, 2.44, -1.66], [0.156, 0.32, 0.156]).rotation.z = Math.PI / 2;
  const top = rescuer(ledge, 0xef7b32, [3.47, 2.21, -1.72], 0xffe6ac);
  top.person.name = "Mountain winch operator";
  top.person.rotation.y = -0.64;
  return { ledge, anchor, pulley, top };
}

function mountainRescue(): RescueAct {
  const root = new Group();
  const rig = climbingRig(root);
  const sling = litter(root, 0xff8427, false);
  const guide = rescuer(root, 0x3479a2, [0, floor, 0], 0xfbd56a);
  guide.person.name = "Mountain rope guide";
  const lines = [
    cable(root, 0.026, 0xffc758),
    cable(root, 0.016, 0xe9c77d),
    cable(root, 0.016, 0xe9c77d),
  ];
  const lower = new Vector3();
  const joining = new Vector3();
  const stay = new Vector3();
  return {
    root,
    update(t, rider) {
      const deploy = fade(0.75, 2.45, t);
      const load = fade(2.54, 3.22, t);
      const lift = fade(3.35, 5.92, t);
      const shelf = fade(4.65, 5.99, t);
      rig.ledge.visible = t >= 0.68;
      rig.pulley.rotation.z = deploy * 7 - lift * 11;
      rig.top.arm.rotation.z = -0.6 + Math.sin(t * 11) * 0.35;
      sling.visible = t >= 0.74;
      sling.position.set(
        2.26 * (1 - deploy) + 2.55 * shelf,
        floor + 2.3 * (1 - deploy) + 2.45 * lift,
        -1.31 * (1 - deploy) - 1.28 * shelf,
      );
      sling.rotation.y = 0.15 * (1 - deploy) - 0.24 * shelf;
      joining.copy(sling.position).add(stay.set(0.015, 0.58, 0.02));
      lines[0]?.(rig.anchor, joining, sling.visible);
      for (const [i, side] of [-1, 1].entries())
        lines[i + 1]?.(
          joining,
          lower
            .set(0.72 * side, 0.19, 0)
            .applyEuler(sling.rotation)
            .add(sling.position),
          sling.visible,
        );
      const walk = fade(0.86, 2.27, t);
      const clear = fade(3.06, 4.31, t);
      guide.person.visible = t >= 0.74;
      guide.person.position.set(
        -4.4 + 3.13 * walk - 1.45 * clear,
        floor + Math.sin(t * 18) * 0.045 * (1 - walk + clear),
        -0.45 - 0.45 * clear,
      );
      guide.person.rotation.y = 0.84 - 0.45 * clear;
      guide.arm.rotation.z = -0.8 - 1.22 * fade(1.85, 2.55, t) + 0.88 * clear;
      if (load > 0)
        rider.position.lerp(stay.copy(sling.position).add(lower.set(-0.12, 0.14, 0)), load);
    },
  };
}

export function buildForestMountainRescue(terrain: "forest" | "mountain"): RescueAct {
  return terrain === "forest" ? forestRescue() : mountainRescue();
}
