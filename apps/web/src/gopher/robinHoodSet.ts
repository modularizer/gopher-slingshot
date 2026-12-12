/** Handmade Sherwood set and costume, fitted to the shared Classic gopher rig. */
import {
  BufferGeometry,
  CapsuleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
} from "three";

const color = (value: number, roughness = 0.82, metalness = 0) =>
  new MeshStandardMaterial({ color: value, roughness, metalness });

export function robinHoodSet() {
  const root = new Group();
  const grove = new Group();
  const costume = new Group();
  const hat = new Group();
  const felt = color(0x477632);
  const edge = color(0x1b3920);
  const copper = color(0xd3842e, 0.45, 0.24);
  const crimson = color(0xa22b24);
  const bark = color(0x5a402a);
  const gold = color(0xffb839, 0.28, 0.62);
  const fern = color(0x345e37);
  const spring = color(0x548238);
  const young = color(0x7e9a41);
  const cap = color(0xb25235);
  const visibleGold = new TorusGeometry(0.095, 0.013, 8, 22);

  function leaf(parent: Group, material: MeshStandardMaterial, width: number, height: number) {
    const blade = new BufferGeometry();
    blade.setAttribute(
      "position",
      new Float32BufferAttribute(
        [
          0,
          0,
          0,
          width,
          height * 0.36,
          -0.025,
          width * 0.65,
          height * 0.72,
          0,
          0,
          height,
          0,
          -width * 0.38,
          height * 0.73,
          -0.015,
          -width * 0.62,
          height * 0.38,
          -0.025,
          0,
          height * 0.48,
          0.035,
        ],
        3,
      ),
    );
    blade.setIndex([0, 1, 6, 1, 2, 6, 2, 3, 6, 3, 4, 6, 4, 5, 6, 5, 0, 6]);
    blade.computeVertexNormals();
    const mesh = new Mesh(blade, material);
    mesh.material.side = 2;
    parent.add(mesh);
    return mesh;
  }

  const brim = new Mesh(new SphereGeometry(1, 28, 12), edge);
  brim.scale.set(0.35, 0.072, 0.292);
  hat.add(brim);
  const crown = new Mesh(new ConeGeometry(0.32, 0.3, 28, 3), felt);
  crown.scale.z = 0.83;
  crown.position.y = 0.117;
  crown.rotation.z = -0.31;
  hat.add(crown);
  const band = new Mesh(new TorusGeometry(0.276, 0.022, 8, 36), edge);
  band.rotation.x = Math.PI / 2;
  band.scale.y = 0.82;
  band.position.y = 0.045;
  const feather = leaf(hat, crimson, 0.083, 0.36);
  feather.position.set(0.19, 0.048, 0.1);
  feather.rotation.z = -0.74;
  const quill = new Mesh(new CapsuleGeometry(0.009, 0.28, 4, 6), copper);
  quill.position.set(0.285, 0.166, 0.125);
  quill.rotation.z = -0.74;
  hat.add(band, quill);
  const cape = new Mesh(
    new ConeGeometry(0.37, 0.56, 24, 1, true, Math.PI * 0.1, Math.PI * 1.8),
    felt,
  );
  cape.position.set(0, 0.43, -0.18);
  cape.rotation.set(-0.36, Math.PI, 0);
  cape.scale.z = 0.59;
  // A closed silhouette, but no fabric across the gopher's face or paws.
  const clasp = new Mesh(new SphereGeometry(0.047, 16, 10), copper);
  clasp.position.set(0.044, 0.72, 0.235);
  costume.add(cape, clasp);

  const trees: [number, number][] = [
    [-2.2, -2],
    [-1.75, -3],
    [-1.23, -2.6],
    [-0.75, -4],
    [0.1, -4.7],
    [0.78, -3.8],
    [1.4, -3],
    [2.0, -2.1],
  ];
  trees.forEach(([x, z], index) => {
    const trunk = new Mesh(new CylinderGeometry(0.075 + (index % 3) * 0.03, 0.14, 3.8, 8), bark);
    trunk.position.set(x, 1.6, z);
    trunk.rotation.z = index % 2 ? 0.09 : -0.12;
    grove.add(trunk);
    for (let j = 0; j < 3; j++) {
      const bough = new Mesh(new SphereGeometry(0.64, 12, 10), fern);
      bough.scale.set(1.17, 0.58, 0.87);
      bough.position.set(x + j * 0.26 - 0.26, 1.96 + j * 0.23, z + j * 0.15);
      grove.add(bough);
    }
  });
  const ground = new Mesh(new CylinderGeometry(4.8, 5.1, 0.12, 48), color(0x263e23));
  ground.position.set(0, -0.075, -1.4);
  const log = new Mesh(new CylinderGeometry(0.17, 0.21, 0.48, 14), bark);
  log.position.set(0.47, 0.19, 0.18);
  log.rotation.z = 1.24;
  root.add(grove, ground, log);
  for (const [x, z, scale] of [
    [-1.4, 0.38, 0.74],
    [1.44, 0.27, 0.64],
    [-0.97, -0.38, 0.6],
    [0.91, -0.81, 0.76],
  ] as const) {
    const clump = new Group();
    clump.position.set(x, 0, z);
    clump.scale.setScalar(scale);
    for (let i = 0; i < 8; i++) {
      const blade = leaf(
        clump,
        i % 3 === 0 ? young : spring,
        0.052 + (i % 3) * 0.014,
        0.19 + (i % 5) * 0.06,
      );
      blade.rotation.set(0.14 * (i % 3), i * 0.7, (i - 3.5) * 0.31);
      blade.position.x = (i - 3.5) * 0.035;
    }
    root.add(clump);
  }
  const stalk = color(0xf0d2a6);
  for (const [x, z, h] of [
    [-1.2, 0.3, 0.16],
    [1.51, 0.22, 0.1],
    [1.41, 0.29, 0.14],
  ] as const) {
    const stem = new Mesh(new CapsuleGeometry(0.025, h * 0.62, 4, 9), stalk);
    stem.position.set(x, h * 0.52, z);
    const top = new Mesh(new SphereGeometry(1, 14, 8), cap);
    top.position.set(x, h, z);
    top.scale.set(h * 0.49, h * 0.29, h * 0.45);
    root.add(stem, top);
  }

  const purse = new Group();
  const canvas = color(0xaa763a);
  const bag = new Mesh(new SphereGeometry(1, 22, 16), canvas);
  bag.scale.set(0.2, 0.21, 0.144);
  const neck = new Mesh(new ConeGeometry(0.116, 0.17, 16), canvas);
  neck.rotation.z = Math.PI;
  neck.position.y = 0.17;
  const cord = new Mesh(new TorusGeometry(0.065, 0.018, 8, 20), crimson);
  cord.rotation.x = Math.PI / 2;
  cord.position.y = 0.131;
  purse.add(bag, neck, cord);
  root.add(purse);

  const coins = Array.from({ length: 8 }, () => {
    const coin = new Group();
    const disk = new Mesh(new CylinderGeometry(0.099, 0.099, 0.026, 24), gold);
    disk.rotation.x = Math.PI / 2;
    const rim = new Mesh(visibleGold, copper);
    rim.position.z = 0.014;
    const acorn = new Mesh(new SphereGeometry(0.038, 12, 8), copper);
    acorn.scale.y = 1.25;
    acorn.position.z = 0.012;
    coin.add(disk, rim, acorn);
    root.add(coin);
    return coin;
  });
  return { root, costume, hat, purse, coins };
}
