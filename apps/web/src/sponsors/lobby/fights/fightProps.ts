/** Simple silhouette-first toys for the wardrobe's three harmless throw gags. */
import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { FightKind } from "./fightTiming";

function attach(
  parent: Group,
  geometry: BufferGeometry,
  paint: MeshStandardMaterial,
  x = 0,
  y = 0,
  z = 0,
) {
  const shape = new Mesh(geometry, paint);
  shape.position.set(x, y, z);
  parent.add(shape);
  return shape;
}

const matte = (color: string) => new MeshStandardMaterial({ color, roughness: 0.92 });

function pillow() {
  const prop = new Group();
  const shell = matte("#6393ee");
  const piping = matte("#c6e1ff");
  const stripe = matte("#8ebcff");
  const base = attach(prop, new RoundedBoxGeometry(0.43, 0.31, 0.21, 3, 0.079), shell);
  base.rotation.z = 0.12;
  const seam = attach(prop, new RoundedBoxGeometry(0.443, 0.324, 0.05, 2, 0.022), piping);
  seam.rotation.z = 0.12;
  const back = attach(
    prop,
    new RoundedBoxGeometry(0.435, 0.318, 0.096, 3, 0.045),
    stripe,
    0,
    0,
    0.038,
  );
  back.rotation.z = 0.12;
  const tuckGeometry = new SphereGeometry(0.024, 8, 6);
  for (const x of [-0.165, 0.165]) {
    for (const y of [-0.108, 0.108]) {
      attach(prop, tuckGeometry, shell, x, y + x * 0.12, 0.085);
    }
  }
  const tag = attach(prop, new BoxGeometry(0.051, 0.045, 0.013), piping, 0.229, -0.025, 0);
  tag.rotation.z = -0.31;
  return prop;
}

function berryPie() {
  const prop = new Group();
  const crust = matte("#e8a549");
  const tin = matte("#f2d492");
  const filling = matte("#b13d61");
  const berry = matte("#78294e");
  attach(prop, new CylinderGeometry(0.193, 0.15, 0.042, 24), tin, 0, -0.043, 0);
  attach(prop, new CylinderGeometry(0.209, 0.173, 0.069, 24), crust, 0, 0, 0);
  attach(prop, new CylinderGeometry(0.173, 0.183, 0.018, 22), filling, 0, 0.035, 0);
  const crumbs = new SphereGeometry(0.035, 8, 6);
  for (let i = 0; i < 12; i++) {
    const t = (i * Math.PI) / 6;
    const bead = attach(prop, crumbs, crust, 0.181 * Math.cos(t), 0.049, 0.181 * Math.sin(t));
    bead.scale.y = 0.58;
  }
  const berryGeo = new IcosahedronGeometry(0.034, 1);
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    attach(prop, berryGeo, berry, Math.cos(a) * 0.077, 0.064, Math.sin(a) * 0.077);
  }
  return prop;
}

function snowball() {
  const prop = new Group();
  const ice = matte("#e2f8ff");
  const frost = matte("#b9e9fa");
  attach(prop, new IcosahedronGeometry(0.171, 2), ice);
  const clump = new IcosahedronGeometry(0.056, 1);
  const point = new Vector3();
  for (let i = 0; i < 12; i++) {
    const y = (i / 11) * 2 - 1;
    const shaft = Math.sqrt(1 - y * y);
    const turn = i * 2.399;
    point.set(Math.cos(turn) * shaft, y, Math.sin(turn) * shaft).multiplyScalar(0.13);
    attach(prop, clump, i % 5 === 0 ? frost : ice, point.x, point.y, point.z);
  }
  return prop;
}

export function makeFightProp(kind: FightKind): Group {
  switch (kind) {
    case "pillow":
      return pillow();
    case "food":
      return berryPie();
    case "snowball":
      return snowball();
  }
}
