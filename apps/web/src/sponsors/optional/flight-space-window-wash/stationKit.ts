/** A lightweight pressure-module set with real viewport opening and broad blue solar arrays. */
import {
  BoxGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Object3D,
  Mesh,
  type MeshStandardMaterial,
  Path,
  Shape,
  TorusGeometry,
  Vector3,
} from "three";
import { ellipse, paint } from "../../air/airProps";

function box(
  root: Group,
  material: MeshStandardMaterial,
  p: Vector3,
  sx: number,
  sy: number,
  sz: number,
): Mesh {
  const item = new Mesh(new BoxGeometry(sx, sy, sz), material);
  item.position.copy(p);
  root.add(item);
  return item;
}

function cylinder(root: Group, x: number, y: number, z: number) {
  const module = new Group(),
    silver = paint(0xbcc5ca, 0.38),
    seam = paint(0x7d8995, 0.64);
  module.position.set(x, y, z);
  const core = new Mesh(new CylinderGeometry(0.71, 0.71, 1.36, 28), silver);
  core.rotation.z = Math.PI / 2;
  module.add(core);
  for (const i of [-0.52, -0.32, 0.36, 0.62]) {
    const band = new Mesh(new TorusGeometry(0.714, 0.027, 8, 30), seam);
    band.rotation.y = Math.PI / 2;
    band.position.x = i;
    module.add(band);
  }
  const docking = new Mesh(new TorusGeometry(0.46, 0.057, 9, 32), silver);
  docking.rotation.y = Math.PI / 2;
  docking.position.x = -0.72;
  module.add(docking);
  root.add(module);
}

function solar(root: Group, x: number, y: number, z: number, angle: number) {
  const array = new Group();
  const frame = paint(0x727e8a, 0.4),
    separators = paint(0x6b97b8, 0.64);
  const cellsA = paint(0x164478, 0.3),
    cellsB = paint(0x235a96, 0.34);
  const p = new Vector3();
  box(array, frame, p.set(0, 0, -0.018), 0.93, 1.62, 0.056);
  const grid = new InstancedMesh(new BoxGeometry(1, 1, 1), separators, 32);
  const marker = new Object3D();
  let line = 0;
  const bar = (x: number, y: number, w: number, h: number): void => {
    marker.position.set(x, y, 0.032);
    marker.scale.set(w, h, 0.004);
    marker.updateMatrix();
    grid.setMatrixAt(line++, marker.matrix);
  };
  for (let j = 0; j < 2; j++) {
    const xcell = (j - 0.5) * 0.44;
    box(array, j ? cellsA : cellsB, p.set(xcell, 0, 0.013), 0.422, 1.573, 0.031);
    for (let i = 0; i < 12; i++) bar(xcell, (i - 5.5) * 0.125, 0.416, 0.006);
    for (let i = 0; i < 4; i++) bar(xcell + (i - 1.5) * 0.107, 0, 0.004, 1.56);
  }
  grid.instanceMatrix.needsUpdate = true;
  array.add(grid);
  array.position.set(x, y, z);
  array.rotation.y = angle;
  root.add(array);
}

function rails(root: Group) {
  const p = new Vector3();
  const metal = paint(0x9eb1bb, 0.38);
  for (const y of [0.63, 0.91]) box(root, metal, p.set(0.32, y, -0.67), 7.46, 0.042, 0.08);
  for (let i = 0; i < 13; i++) {
    const strut = box(root, metal, p.set(i * 0.54 - 2.9, 0.77, -0.67), 0.58, 0.03, 0.055);
    strut.rotation.z = (i % 2 ? 1 : -1) * 0.47;
  }
}

function facade(root: Group) {
  const wall = new Shape();
  wall.moveTo(-2.08, -0.63);
  wall.lineTo(2.23, -0.63);
  wall.lineTo(2.23, 0.83);
  wall.lineTo(-2.08, 0.83);
  wall.closePath();
  const hole = new Path();
  hole.absarc(0.04, 0.23, 0.324, 0, Math.PI * 2, true);
  wall.holes.push(hole);
  const wallPaint = paint(0xb9c4c7, 0.56);
  wallPaint.side = DoubleSide;
  root.add(
    new Mesh(
      new ExtrudeGeometry(wall, { steps: 1, depth: 0.064, curveSegments: 32, bevelEnabled: false }),
      wallPaint,
    ),
  );
  const silver = paint(0xe7eef0, 0.34),
    lug = paint(0x647684, 0.41);
  const ring = new Mesh(new TorusGeometry(0.345, 0.054, 10, 44), silver);
  ring.position.set(0.04, 0.23, 0.075);
  root.add(ring);
  for (let i = 0; i < 17; ++i) {
    const a = (i / 17) * Math.PI * 2;
    ellipse(
      root,
      lug,
      0.04 + 0.346 * Math.cos(a),
      0.23 + 0.346 * Math.sin(a),
      0.124,
      0.014,
      0.014,
      0.008,
      8,
    );
  }
  const panel = paint(0xb57732),
    vent = paint(0xd9a253);
  const p = new Vector3();
  for (const x of [-1.78, -1.28, 0.79, 1.28, 1.79]) {
    box(root, panel, p.set(x, -0.04, 0.103), 0.31, 0.48, 0.062);
    for (let slat = 0; slat < 6; slat++)
      box(root, vent, p.set(x, -0.232 + 0.079 * slat, 0.144), 0.285, 0.019, 0.018);
    box(root, vent, p.set(x, -0.529, 0.107), 0.17, 0.03, 0.06);
  }
  for (const y of [-0.626, 0.817])
    box(root, paint(0x425e72), p.set(0.07, y, 0.032), 4.31, 0.065, 0.14);
}

export function stationKit() {
  const hull = new Group(),
    slot = new Group();
  hull.name = "Wash station · pressure hull and photovoltaic truss";
  facade(hull);
  cylinder(hull, -1.89, 0.15, -0.84);
  cylinder(hull, 1.69, 0.15, -0.84);
  rails(hull);
  for (const x of [-3.24, -2.19, 2.73, 3.75]) solar(hull, x, 0.75, -0.54, 0.12);
  box(hull, paint(0x18252d), new Vector3(0.04, 0.23, -0.61), 0.83, 0.77, 0.08);
  box(hull, paint(0x426d86), new Vector3(0.04, 0.08, 0.2), 0.52, 0.096, 0.023);
  slot.position.set(0.04, -0.18, -0.25);
  slot.scale.setScalar(0.61);
  hull.add(slot);
  return { hull, slot };
}
