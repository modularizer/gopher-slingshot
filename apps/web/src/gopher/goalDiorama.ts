/** A little climbing trail for the avatar to explore on the goals screen. */
import {
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  PointLight,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
  type Material,
} from "three";
import { disposeTurntableArt } from "./disposeTurntableArt";

export function goalDiorama(accent: number) {
  const root = new Group();
  const earth = new MeshStandardMaterial({ color: 0x504038, roughness: 0.94, flatShading: true });
  const cliff = new MeshStandardMaterial({ color: 0x62745f, roughness: 0.96, flatShading: true });
  const meadow = new MeshStandardMaterial({ color: 0x74933c, roughness: 0.87, flatShading: true });
  const path = new MeshStandardMaterial({ color: 0xc4a16b, roughness: 1 });
  const bark = new MeshStandardMaterial({ color: 0x736044, roughness: 0.91 });
  const leaves = new MeshStandardMaterial({ color: 0x3d6745, roughness: 0.86, flatShading: true });
  const pennant = new MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 0.2,
    roughness: 0.37,
    side: DoubleSide,
  });
  const halo = new MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 0.52,
    metalness: 0.35,
    roughness: 0.23,
  });
  const rootLight = new PointLight(accent, 0.37, 2.8);
  rootLight.position.set(0.4, 0.42, -0.5);
  root.add(rootLight);
  function add(geometry: BufferGeometry, material: Material, position: [number, number, number]) {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(...position);
    root.add(mesh);
    return mesh;
  }
  add(new CylinderGeometry(0.72, 0.56, 0.18, 11), earth, [0, -0.13, 0]);
  add(new CylinderGeometry(0.73, 0.72, 0.041, 11), meadow, [0, -0.025, 0]);
  add(new CylinderGeometry(0.35, 0.39, 0.026, 12), path, [0, -0.012, 0.11]);
  for (const [x, z, r, y] of [
    [-0.57, -0.35, 0.2, 0.1],
    [-0.48, -0.56, 0.19, 0.22],
    [0.52, -0.44, 0.2, 0.15],
    [0.47, -0.65, 0.19, 0.29],
    [0.4, -0.83, 0.17, 0.46],
    [-0.68, -0.33, 0.16, 0.06],
    [0.53, 0.12, 0.13, 0.015],
    [-0.42, 0.35, 0.1, 0.005],
  ] as const) {
    const boulder = add(new IcosahedronGeometry(r, 0), cliff, [x, y, z]);
    boulder.scale.set(1.12, 1.4, 0.91);
    boulder.rotation.y = x * 5;
  }
  for (const [x, z, height] of [
    [-0.47, -0.43, 0.46],
    [-0.64, -0.34, 0.29],
    [0.61, -0.31, 0.36],
  ] as const) {
    add(new CylinderGeometry(0.014, 0.022, height, 7), bark, [x, height * 0.52, z]);
    for (const tier of [0.55, 0.78, 0.98])
      add(new ConeGeometry(height * (0.31 - tier * 0.12), height * 0.56, 7), leaves, [
        x,
        height * tier,
        z,
      ]);
  }
  for (const [x, z] of [
    [0.49, 0.33],
    [-0.45, 0.29],
    [0.26, 0.58],
    [-0.59, 0.16],
  ] as const) {
    const tuft = add(new SphereGeometry(0.05, 6, 4), meadow, [x, 0.012, z]);
    tuft.scale.set(1.4, 0.96, 1);
  }
  add(new CylinderGeometry(0.011, 0.013, 0.56, 8), bark, [0.43, 0.76, -0.76]);
  const flag = add(new ConeGeometry(0.112, 0.21, 3, 1), pennant, [0.54, 0.96, -0.76]);
  flag.rotation.z = -Math.PI / 2;
  flag.scale.z = 0.18;
  const ring = add(new TorusGeometry(0.235, 0.009, 8, 64), halo, [-0.21, 0.73, -0.65]);
  ring.rotation.set(0.18, 0.07, 0);
  const outer = add(new TorusGeometry(0.285, 0.004, 8, 64), halo, [-0.21, 0.73, -0.65]);
  outer.rotation.copy(ring.rotation);
  return {
    root,
    tint(color: number) {
      for (const mat of [pennant, halo]) {
        mat.color.setHex(color);
        mat.emissive.setHex(color);
      }
      rootLight.color.setHex(color);
    },
    dispose() {
      disposeTurntableArt(root);
    },
  };
}
