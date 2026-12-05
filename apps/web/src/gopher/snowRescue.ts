/** Ski patrol brings a tracked snowmobile and a towable rescue sled. */
import {
  BoxGeometry,
  CapsuleGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
} from "three";

import type { RescueAct } from "./terrainRescueKit";

const STAGING_X = 2.1;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (value: number) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};

/** A low-slung tracked snowmobile pulls a toboggan into the powder drift. */
export function buildSnowRescue(): RescueAct {
  const root = new Group();
  root.name = "snow-patrol-rescue";
  const convoy = new Group();
  convoy.name = "patrol-convoy";
  root.add(convoy);

  const red = new MeshStandardMaterial({ color: 0xe53930, roughness: 0.46 });
  const dark = new MeshStandardMaterial({ color: 0x16222c, roughness: 0.82 });
  const trim = new MeshStandardMaterial({ color: 0x415464, metalness: 0.22 });
  const snow = new MeshStandardMaterial({ color: 0xe9f7ff, roughness: 0.95 });
  const amber = new MeshStandardMaterial({
    color: 0xffbb53,
    emissive: 0xff7800,
    emissiveIntensity: 0.8,
  });
  const light = new MeshStandardMaterial({
    color: 0xeffcff,
    emissive: 0xb9eaff,
    emissiveIntensity: 0.75,
  });
  const glass = new MeshStandardMaterial({
    color: 0x8fd3f5,
    opacity: 0.65,
    transparent: true,
    roughness: 0.18,
    depthWrite: false,
  });

  function box(
    group: Group,
    dimensions: [number, number, number],
    position: [number, number, number],
    material: MeshStandardMaterial,
  ) {
    const mesh = new Mesh(new BoxGeometry(...dimensions), material);
    mesh.position.set(...position);
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  }

  const machine = new Group();
  machine.name = "ski-patrol-snowmobile";
  convoy.add(machine);
  const track = new Mesh(new CapsuleGeometry(0.16, 0.9, 4, 10), dark);
  track.rotation.z = Math.PI / 2;
  track.scale.x = 1.04;
  track.scale.z = 2;
  track.position.set(-0.43, 0.02, 0);
  machine.add(track);
  for (let i = 0; i < 7; i++) {
    box(machine, [0.055, 0.024, 0.63], [-0.9 + i * 0.15, -0.12, 0], trim);
  }
  box(machine, [1.66, 0.2, 0.64], [-0.1, 0.23, 0], red);
  box(machine, [0.58, 0.13, 0.54], [-0.43, 0.41, 0], dark);
  for (const z of [-0.322, 0.322]) {
    box(machine, [0.21, 0.049, 0.018], [0.02, 0.23, z], snow);
    box(machine, [0.049, 0.15, 0.018], [0.02, 0.23, z], snow);
  }
  const hood = box(machine, [0.88, 0.28, 0.71], [0.49, 0.43, 0], red);
  hood.rotation.z = -0.18;
  box(machine, [0.035, 0.12, 0.36], [0.94, 0.36, 0], light);
  const windshield = box(machine, [0.055, 0.37, 0.52], [0.38, 0.69, 0], glass);
  windshield.rotation.z = 0.42;
  box(machine, [0.09, 0.09, 0.65], [0.14, 0.7, 0], dark);
  const beacon = new Mesh(new CylinderGeometry(0.085, 0.1, 0.12, 10), amber);
  beacon.name = "patrol-amber-beacon";
  beacon.position.set(-0.87, 0.59, 0);
  machine.add(beacon);
  for (const z of [-0.38, 0.38]) {
    const ski = box(machine, [0.91, 0.065, 0.17], [0.61, -0.12, z], dark);
    ski.name = "snowmobile-ski";
    const curl = box(machine, [0.22, 0.065, 0.17], [1.1, -0.066, z], dark);
    curl.rotation.z = 0.42;
    box(machine, [0.07, 0.32, 0.075], [0.58, 0.035, z], trim).rotation.z = -0.26;
  }

  const patrol = new Group();
  patrol.name = "ski-patrol-operator";
  patrol.position.set(-0.25, 0.52, 0);
  machine.add(patrol);
  const parka = new Mesh(new CapsuleGeometry(0.21, 0.3, 4, 12), red);
  parka.position.y = 0.29;
  parka.rotation.z = -0.24;
  patrol.add(parka);
  const helmet = new Mesh(new SphereGeometry(0.2, 14, 10), snow);
  helmet.position.set(0.1, 0.66, 0);
  patrol.add(helmet);
  const goggles = new Mesh(new SphereGeometry(0.145, 12, 8), dark);
  goggles.position.set(0.246, 0.665, 0);
  goggles.scale.set(0.35, 0.55, 1.02);
  patrol.add(goggles);
  for (const z of [-0.18, 0.18]) {
    box(patrol, [0.31, 0.13, 0.13], [0.17, 0.32, z], red).rotation.z = -0.26;
    box(patrol, [0.26, 0.135, 0.15], [0.095, -0.03, z], dark).rotation.z = -0.46;
  }

  const toboggan = new Group();
  toboggan.name = "ski-patrol-rescue-toboggan";
  toboggan.position.x = -STAGING_X;
  convoy.add(toboggan);
  box(toboggan, [1.36, 0.1, 0.75], [0, -0.034, 0], red);
  box(toboggan, [1.02, 0.035, 0.53], [0, 0.032, 0], dark);
  box(toboggan, [0.25, 0.1, 0.75], [0.72, 0.008, 0], red).rotation.z = 0.33;
  box(toboggan, [0.23, 0.11, 0.73], [-0.66, 0.03, 0], red);
  for (const z of [-0.34, 0.34]) {
    box(toboggan, [1.36, 0.14, 0.075], [0, 0.033, z], red);
    box(toboggan, [1.16, 0.049, 0.05], [0, 0.085, z], light);
    box(toboggan, [1.23, 0.045, 0.07], [0, -0.091, z * 0.73], trim);
    box(toboggan, [0.51, 0.045, 0.045], [0.82, 0.05, z * 0.59], trim).rotation.y = z * 0.7;
  }

  const powderMaterial = new MeshStandardMaterial({
    color: 0xdbefff,
    transparent: true,
    opacity: 0.57,
    roughness: 1,
    depthWrite: false,
  });
  const powder = new InstancedMesh(new SphereGeometry(1, 8, 5), powderMaterial, 30);
  powder.name = "snowmobile-powder-wake";
  powder.frustumCulled = false;
  root.add(powder);
  const dummy = new Object3D();

  const xAt = (elapsed: number) =>
    -8.3 +
    (STAGING_X + 8.3) * smooth((elapsed - 0.65) / 1.75) +
    9.9 * Math.pow(clamp((elapsed - 3.35) / 2.65), 1.42);

  return {
    root,
    update(elapsed, rider) {
      convoy.visible = elapsed >= 0.65;
      convoy.position.x = xAt(elapsed);
      const drive = Math.min(1, Math.abs(xAt(elapsed) - xAt(elapsed - 0.05)) * 3.8);
      machine.position.y = Math.sin(elapsed * 24) * 0.017 * drive;
      machine.rotation.z = drive * Math.sin(elapsed * 18) * 0.024;
      toboggan.position.y = Math.sin(elapsed * 15) * 0.028 * drive;
      patrol.rotation.z = -0.12 * drive;
      amber.emissiveIntensity = 0.3 + 2 * Math.pow((1 + Math.sin(elapsed * 17)) / 2, 5);

      if (elapsed >= 2.4) {
        const pickup = smooth((elapsed - 2.4) / 0.95);
        rider.position.set(
          rider.position.x * (1 - pickup) + (convoy.position.x - STAGING_X) * pickup,
          rider.position.y * (1 - pickup) +
            (0.095 + toboggan.position.y) * pickup +
            0.32 * Math.sin(Math.PI * pickup),
          rider.position.z * (1 - pickup),
        );
        rider.rotation.set(
          rider.rotation.x * (1 - pickup),
          rider.rotation.y * (1 - pickup) + (Math.PI / 2) * pickup,
          rider.rotation.z * (1 - pickup) - 0.16 * pickup,
        );
      }

      powder.visible = convoy.visible;
      for (let i = 0; i < powder.count; i++) {
        const phase = (((elapsed * 1.25 + i * 0.618034) % 1) + 1) % 1;
        const emitted = elapsed - phase * 0.8;
        const velocity = Math.abs(xAt(emitted) - xAt(emitted - 0.05));
        const visible = velocity > 0.065;
        dummy.position.set(
          xAt(emitted) - 0.86 - phase * 0.7,
          -0.12 + 0.55 * Math.sin(Math.PI * phase),
          Math.sin(i * 4.612) * (0.28 + phase * 0.68),
        );
        const radius = visible ? (0.04 + 0.19 * phase) * (1 - phase ** 3) : 0;
        dummy.scale.set(radius * 1.45, radius * 0.73, radius);
        dummy.updateMatrix();
        powder.setMatrixAt(i, dummy.matrix);
      }
      powder.instanceMatrix.needsUpdate = true;
    },
  };
}
