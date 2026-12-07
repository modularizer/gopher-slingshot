/** Rebuilt the original cocktail-paper umbrella and perforated clipping-wire colander from the approved cut. */
import {
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
} from "three";

export function umbrellaProp() {
  const root = new Group(),
    canopy = new Group();
  root.add(canopy);
  const cream = new MeshStandardMaterial({ color: 0xffe3a8, roughness: 0.71 });
  const sunny = new MeshStandardMaterial({ color: 0xf1b93b, roughness: 0.71 });
  const coral = new MeshStandardMaterial({ color: 0xf16c75, roughness: 0.73 });
  const brown = new MeshStandardMaterial({ color: 0x8d5135, roughness: 0.64 });
  const shaft = new Mesh(new CylinderGeometry(0.014, 0.017, 0.57, 8), brown);
  shaft.position.y = 0.29;
  root.add(shaft);
  const handle = new Mesh(new TorusGeometry(0.037, 0.014, 6, 12, Math.PI * 1.4), brown);
  handle.position.set(0.027, 0.01, 0.007);
  root.add(handle);
  for (let i = 0; i < 8; i++) {
    const panel = new Mesh(
      new SphereGeometry(0.475, 8, 7, (i * Math.PI) / 4, Math.PI / 4, 0, Math.PI / 2),
      i % 2 ? coral : sunny,
    );
    panel.scale.y = 0.31;
    canopy.add(panel);
  }
  const brim = new Mesh(new TorusGeometry(0.475, 0.018, 6, 32), cream);
  brim.rotation.x = -Math.PI / 2;
  canopy.add(brim);
  const cherry = new Mesh(new SphereGeometry(0.047, 12, 8), coral);
  cherry.position.y = 0.16;
  canopy.add(cherry);
  canopy.position.y = 0.55;
  return { root, canopy };
}

export function colanderProp() {
  const root = new Group();
  const enamel = new MeshStandardMaterial({ color: 0xc8dce2, metalness: 0.48, roughness: 0.41 });
  for (const [radius, y] of [
    [0.2, 0.01],
    [0.171, 0.058],
    [0.131, 0.101],
    [0.067, 0.142],
  ] as const) {
    const ring = new Mesh(new TorusGeometry(radius, 0.009, 6, 32), enamel);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = y;
    root.add(ring);
  }
  for (let i = 0; i < 8; i++) {
    const rib = new Mesh(new TorusGeometry(0.2, 0.007, 5, 9, Math.PI / 2.16), enamel);
    rib.position.y = 0.015;
    rib.scale.set(1.14, 0.74, 1);
    rib.rotateY((i * Math.PI) / 4);
    root.add(rib);
  }
  for (const side of [-1, 1]) {
    const grip = new Mesh(new TorusGeometry(0.058, 0.014, 6, 12), enamel);
    grip.rotation.x = -Math.PI / 2;
    grip.position.set(side * 0.21, 0.004, 0);
    grip.scale.x = 0.78;
    root.add(grip);
  }
  return root;
}
