/** Small reusable geometric details for the illustrated slingshot props. */
import {
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from "three";

export type Point = readonly [number, number, number];
const LEAF = new Shape();
LEAF.moveTo(0, 0);
LEAF.quadraticCurveTo(0.77, -0.46, 1, 0);
LEAF.quadraticCurveTo(0.66, 0.44, 0, 0);

export const paint = {
  navy: 0x172b40,
  wood: 0xb77a3f,
  bark: 0x88512d,
  grain: 0xe7b778,
  leaf: 0x567d3d,
  elastic: 0xf7dda9,
  leather: 0x83512f,
  metal: 0x99b6c3,
  steel: 0xe1eae6,
  alloy: 0x4f7487,
  bronze: 0xedb954,
  orange: 0xea7545,
  flame: 0xffd07a,
  cyan: 0x43d5c2,
  aqua: 0xaafcf0,
};

/** Material palette based on the checked-in launcher illustrations. */
export type Coats = ReturnType<typeof makeCoats>;

/** Build per-scene materials so releasing one scene cannot destroy another's materials. */
export function makeCoats() {
  const standard = (color: number, roughness = 0.67, metalness = 0, emissive = 0) =>
    new MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity: 0.48 });
  return {
    wood: standard(paint.wood),
    bark: standard(paint.bark, 0.94),
    grain: standard(paint.grain),
    sage: standard(paint.leaf),
    leaf: standard(0x80a94c),
    lime: standard(0xb3d169),
    leather: standard(paint.leather, 0.92),
    elastic: standard(paint.elastic),
    gold: standard(paint.bronze, 0.31, 0.32),
    navy: standard(paint.navy, 0.62, 0.12),
    alloy: standard(paint.alloy, 0.47, 0.45),
    metal: standard(paint.metal, 0.36, 0.42),
    steel: standard(paint.steel, 0.28, 0.35),
    orange: standard(paint.orange, 0.42, 0.15),
    glow: standard(paint.cyan, 0.32, 0.12, paint.cyan),
    light: standard(paint.aqua, 0.26, 0.15, paint.aqua),
  };
}

function add<T extends Mesh>(parent: Group, mesh: T, position: Point): T {
  mesh.position.set(...position);
  parent.add(mesh);
  return mesh;
}

/** Draw a genuinely round, curved branch or cable centerline. */
export function tube(parent: Group, m: MeshStandardMaterial, radius: number, points: Point[]) {
  const curve = new CatmullRomCurve3(points.map((point) => new Vector3(...point)));
  return add(parent, new Mesh(new TubeGeometry(curve, 28, radius, 10), m), [0, 0, 0]);
}

/** Draw a rounded cap, grain knot, or accent lighting bulb. */
export function bulb(parent: Group, m: MeshStandardMaterial, p: Point, scale: Point) {
  const mesh = add(parent, new Mesh(new SphereGeometry(1, 12, 8), m), p);
  mesh.scale.set(...scale);
  return mesh;
}

/** Draw a machined rectangular feature. */
export function plate(parent: Group, m: MeshStandardMaterial, p: Point, size: Point, angle = 0) {
  const mesh = add(parent, new Mesh(new BoxGeometry(...size), m), p);
  mesh.rotation.z = angle;
  return mesh;
}

/** Draw a metal fastener or grip collar centered at a given position. */
export function cylinder(
  parent: Group,
  m: MeshStandardMaterial,
  p: Point,
  radius: number,
  depth: number,
  segments = 16,
) {
  return add(parent, new Mesh(new CylinderGeometry(radius, radius, depth, segments), m), p);
}

/** Draw a convex, non-billboard leaf with a modeled central vein. */
export function leaf(parent: Group, m: Coats, p: Point, size: number, angle: number) {
  const group = new Group();
  group.position.set(...p);
  group.scale.setScalar(size);
  group.rotation.set(0.15, -0.36, angle);
  const geometry = new ExtrudeGeometry(LEAF, {
    depth: 0.025,
    steps: 1,
    curveSegments: 9,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  add(group, new Mesh(geometry, m.leaf), [0, 0, 0]);
  tube(group, m.sage, 0.022, [
    [0, 0, 0.06],
    [0.34, 0.016, 0.066],
    [0.78, 0.0, 0.06],
  ]);
  parent.add(group);
}

/** Draw a face-on or angled mounting ring in 3D. */
export function ring(
  parent: Group,
  m: MeshStandardMaterial,
  p: Point,
  radius: number,
  thickness: number,
  arc = Math.PI * 2,
) {
  return add(parent, new Mesh(new TorusGeometry(radius, thickness, 8, 32, arc), m), p);
}
