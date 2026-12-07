/** A portable restroom shell shared by the lobby and still/render review sets. */
import {
  BufferGeometry,
  CylinderGeometry,
  Group,
  Material,
  Mesh,
  MeshStandardMaterial,
  TorusGeometry,
  Vector3,
} from "three";
import { anchored, paint, panel, plasticMaps } from "./portableShellGeometry";

function materials() {
  const map = plasticMaps();
  const plastic = (color: number, roughness = 0.46) =>
    new MeshStandardMaterial({
      color,
      roughness,
      bumpMap: map,
      bumpScale: 0.014,
    });
  return {
    map,
    teal: plastic(0x168c92),
    edge: plastic(0x0a5767),
    rib: plastic(0x159197),
    door: plastic(0x11818b),
    light: plastic(0xe6f3ea, 0.53),
    floor: plastic(0x343d42, 0.74),
    dark: paint(0x12232b, 0.82),
    metal: paint(0x9aa7a8, 0.38, 0.65),
    inset: paint(0x344a57, 0.55),
    red: paint(0xe6503d, 0.39),
    green: paint(0x6eb367, 0.4),
    plaque: paint(0xf1efe0, 0.64),
    glyph: paint(0x254a54, 0.64),
  };
}
type Paint = ReturnType<typeof materials>;
function tile(
  root: Group,
  paint: MeshStandardMaterial,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r = 0.018,
) {
  return panel(root, paint, w, h, d, r, x, y, z, Math.min(0.009, r * 0.46, d * 0.3));
}
function bolt(
  root: Group,
  paint: MeshStandardMaterial,
  x: number,
  y: number,
  z: number,
  r = 0.012,
) {
  const part = new Mesh(new CylinderGeometry(r, r, 0.018, 6), paint);
  part.rotation.x = Math.PI / 2;
  part.position.set(x, y, z);
  root.add(part);
  return part;
}
function baseAndTop(root: Group, m: Paint) {
  const base = tile(root, m.floor, 0, 0.09, 0, 1.07, 1.08, 0.148, 0.07);
  base.rotation.x = -Math.PI / 2;
  const foundation = tile(root, m.edge, 0, 0.19, 0, 1.03, 1.03, 0.085, 0.055);
  foundation.rotation.x = -Math.PI / 2;
  const roof = tile(root, m.light, 0, 2.11, 0, 1.105, 1.1, 0.085, 0.09);
  roof.rotation.x = -Math.PI / 2;
  const cap = panel(root, m.light, 0.96, 0.93, 0.104, 0.085, 0, 2.179, -0.022, 0.03);
  cap.rotation.x = -Math.PI / 2;
  const foot = tile(root, m.floor, 0, 0.097, 0.56, 0.83, 0.245, 0.105, 0.047);
  foot.rotateX(-Math.PI / 2);
  for (let i = 0; i < 7; i++) {
    const row = tile(root, m.inset, -0.3 + i * 0.1, 0.153, 0.567, 0.041, 0.165, 0.012, 0.012);
    row.rotateX(-Math.PI / 2);
  }
  const stack = new Group();
  stack.position.set(0.32, 2.183, -0.3);
  root.add(stack);
  const pipe = new Mesh(new CylinderGeometry(0.041, 0.045, 0.132, 16), m.floor);
  pipe.position.y = 0.036;
  stack.add(pipe);
  const lip = new Mesh(new CylinderGeometry(0.064, 0.061, 0.031, 16), m.dark);
  lip.position.y = 0.106;
  stack.add(lip);
}
function louvers(side: Group, m: Paint) {
  tile(side, m.edge, 0, 1.81, 0.046, 0.68, 0.224, 0.033, 0.055);
  for (let i = 0; i < 5; i++) {
    tile(side, m.dark, 0, 1.736 + i * 0.036, 0.069, 0.545, 0.018, 0.013, 0.008);
    tile(side, m.rib, 0, 1.746 + i * 0.036, 0.078, 0.548, 0.015, 0.022, 0.007).rotation.x = -0.38;
  }
  for (const x of [-0.299, 0.299]) bolt(side, m.metal, x, 1.82, 0.072, 0.008);
}
function walls(root: Group, m: Paint) {
  for (const z of [-1, 0, 1]) {
    const heading = z === 0 ? Math.PI : (Math.PI / 2) * z;
    const side = anchored(root, new Vector3(z * 0.512, 0, z === 0 ? -0.512 : 0), heading);
    tile(side, m.teal, 0, 1.11, 0, 1.0, 1.84, 0.069, 0.055);
    tile(side, m.edge, 0, 0.343, 0.044, 0.87, 0.215, 0.04, 0.05);
    tile(side, m.teal, 0, 1.01, 0.043, 0.89, 1.12, 0.044, 0.079);
    for (const x of [-0.34, -0.225, -0.11, 0, 0.11, 0.225, 0.34])
      tile(side, m.rib, x, 0.994, 0.074, 0.054, 0.91, 0.054, 0.026);
    louvers(side, m);
  }
  const face = anchored(root, new Vector3(0, 0, 0.51));
  for (const x of [-0.457, 0.457]) {
    tile(face, m.edge, x, 1.112, 0.015, 0.125, 1.85, 0.117, 0.039);
    tile(face, m.teal, x, 1.11, 0.075, 0.067, 1.77, 0.044, 0.028);
  }
  tile(face, m.edge, 0, 1.973, 0.016, 0.8, 0.131, 0.114, 0.037);
}
function doorHandle(door: Group, m: Paint) {
  tile(door, m.inset, 0.644, 0.917, 0.072, 0.101, 0.224, 0.031, 0.03);
  for (const y of [0.865, 0.978]) bolt(door, m.metal, 0.644, y, 0.094, 0.01);
  tile(door, m.metal, 0.634, 0.935, 0.114, 0.072, 0.033, 0.06, 0.014);
  const handle = tile(door, m.metal, 0.602, 0.935, 0.157, 0.145, 0.034, 0.043, 0.017);
  handle.rotation.z = -0.1;
  tile(door, m.dark, 0.641, 1.021, 0.101, 0.079, 0.038, 0.018, 0.015);
  return tile(door, m.green, 0.641, 1.021, 0.113, 0.054, 0.02, 0.01, 0.009);
}
function signPlate(door: Group, m: Paint) {
  tile(door, m.plaque, 0.39, 1.423, 0.068, 0.208, 0.226, 0.022, 0.035);
  const head = new Mesh(new CylinderGeometry(0.019, 0.019, 0.012, 16), m.glyph);
  head.rotation.x = Math.PI / 2;
  head.position.set(0.39, 1.484, 0.086);
  door.add(head);
  tile(door, m.glyph, 0.391, 1.438, 0.086, 0.045, 0.054, 0.011, 0.01);
  for (const d of [-1, 1]) {
    const arm = tile(door, m.glyph, 0.39 + d * 0.035, 1.422, 0.086, 0.015, 0.049, 0.011, 0.007);
    arm.rotation.z = d * 0.42;
    tile(door, m.glyph, 0.39 + d * 0.013, 1.392, 0.087, 0.014, 0.045, 0.012, 0.007);
  }
  tile(door, m.glyph, 0.39, 1.348, 0.088, 0.093, 0.009, 0.01, 0.004);
}
function hinges(root: Group, door: Group, m: Paint) {
  for (const y of [0.39, 0.925, 1.44]) {
    tile(root, m.inset, -0.433, y + 0.169, 0.579, 0.072, 0.122, 0.026, 0.016);
    tile(door, m.inset, 0.028, y, 0.058, 0.083, 0.122, 0.025, 0.016);
    for (const off of [-0.037, 0.037]) {
      bolt(root, m.metal, -0.437, y + off + 0.169, 0.597, 0.008);
      bolt(door, m.metal, 0.044, y + off, 0.077, 0.008);
    }
    for (const off of [-0.039, 0, 0.039]) {
      const metal = new Mesh(new CylinderGeometry(0.018, 0.018, 0.034, 12), m.metal);
      metal.position.set(-0.391, y + off + 0.169, 0.601);
      root.add(metal);
    }
  }
}
function fixtures(root: Group, m: Paint) {
  const bowl = new Mesh(new TorusGeometry(0.155, 0.028, 17, 36), m.light);
  bowl.rotation.x = -Math.PI / 2;
  bowl.position.set(0.033, 0.57, -0.26);
  bowl.scale.y = 1.17;
  root.add(bowl);
  tile(root, m.floor, 0.033, 0.355, -0.27, 0.44, 0.365, 0.3, 0.102);
  tile(root, m.dark, 0.033, 0.548, -0.27, 0.239, 0.045, 0.228, 0.022);
  const basin = new Mesh(new TorusGeometry(0.103, 0.02, 13, 30), m.light);
  basin.rotation.x = -Math.PI / 2;
  basin.position.set(-0.322, 0.84, 0.036);
  root.add(basin);
  tile(root, m.floor, -0.315, 0.76, 0.036, 0.237, 0.16, 0.226, 0.041);
  bolt(root, m.metal, -0.34, 0.855, -0.041, 0.012).rotation.x = 0;
}
function release(root: Group, m: Paint) {
  const assets = new Set<{ dispose(): void }>();
  root.traverse((item) => {
    if (!(item instanceof Mesh)) return;
    const shape: unknown = item.geometry,
      coat: unknown = item.material;
    if (shape instanceof BufferGeometry) assets.add(shape);
    if (coat instanceof Material) assets.add(coat);
  });
  assets.add(m.red);
  assets.add(m.green);
  assets.add(m.map);
  for (const asset of assets) asset.dispose();
}
/** Floor origin, +Z front. Use negative hinge rotation to open outward. */
export function makePortableRestroom() {
  const root = new Group();
  root.name = "Portable restroom molded shell";
  const m = materials();
  baseAndTop(root, m);
  walls(root, m);
  fixtures(root, m);
  const door = anchored(root, new Vector3(-0.391, 0.169, 0.576));
  door.name = "Portable restroom working hinge";
  tile(door, m.edge, 0.391, 0.912, 0, 0.784, 1.78, 0.074, 0.064);
  tile(door, m.door, 0.391, 0.912, 0.039, 0.732, 1.705, 0.057, 0.085);
  tile(door, m.teal, 0.324, 0.632, 0.073, 0.497, 0.842, 0.032, 0.067);
  for (const y of [0.302, 0.45, 0.592, 0.744, 0.896])
    tile(door, m.rib, 0.324, y, 0.095, 0.41, 0.04, 0.049, 0.018);
  signPlate(door, m);
  const occupancy = doorHandle(door, m);
  hinges(root, door, m);
  return {
    root,
    door,
    occupancy,
    setOccupied(active: boolean): void {
      occupancy.material = active ? m.red : m.green;
    },
    dispose(): void {
      release(root, m);
    },
  };
}
