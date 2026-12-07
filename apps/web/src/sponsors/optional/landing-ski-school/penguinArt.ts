/** Recovered approved penguin and slalom skis from the Ski School cut. */
import {
  BoxGeometry,
  CatmullRomCurve3,
  ConeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from "three";
const ellipsoidShape = new SphereGeometry(1, 32, 20);
function oval(parent: Group, paint: MeshStandardMaterial, at: number[], sizes: number[]) {
  const mesh = new Mesh(ellipsoidShape, paint);
  mesh.position.fromArray(at);
  mesh.scale.fromArray(sizes);
  parent.add(mesh);
  return mesh;
}
function glaze(color: number, roughness = 0.72) {
  return new MeshStandardMaterial({ color, roughness });
}
export function makePenguin(scene: Group) {
  const pivot = new Group(),
    body = new Group();
  scene.add(pivot);
  pivot.add(body);
  const ink = glaze(0x233047, 0.6),
    shell = glaze(0xddeaf2),
    sheen = glaze(0x161829, 0.16),
    saffron = glaze(0xf29c35, 0.57),
    scarf = glaze(0xbf314d, 0.96);
  oval(body, ink, [0, 0.34, 0], [0.184, 0.249, 0.144]);
  oval(body, shell, [0, 0.334, 0.086], [0.141, 0.191, 0.09]);
  oval(body, ink, [0, 0.565, 0.02], [0.17, 0.157, 0.142]);
  for (const x of [-1, 1]) {
    oval(body, shell, [x * 0.058, 0.56, 0.112], [0.079, 0.094, 0.057]);
    oval(body, saffron, [x * 0.077, 0.099, 0.054], [0.057, 0.03, 0.09]);
    oval(body, sheen, [x * 0.054, 0.592, 0.163], [0.024, 0.033, 0.014]);
    oval(body, shell, [x * 0.053 - 0.006, 0.605, 0.175], [0.007, 0.008, 0.006]);
  }
  const beak = new Mesh(new ConeGeometry(0.058, 0.103, 24), saffron);
  beak.scale.z = 0.54;
  beak.position.set(0, 0.542, 0.179);
  beak.rotation.x = Math.PI / 2 + 0.17;
  body.add(beak);
  oval(body, scarf, [0, 0.444, 0.012], [0.158, 0.043, 0.135]);
  oval(body, scarf, [0.134, 0.43, 0.064], [0.052, 0.043, 0.042]);
  const tail = oval(body, scarf, [0.177, 0.346, 0.027], [0.044, 0.125, 0.024]);
  tail.rotation.z = 0.43;
  const flippers = [-1, 1].map((x) => {
    const joint = new Group();
    body.add(joint);
    joint.position.set(x * 0.145, 0.415, 0.005);
    oval(joint, ink, [x * 0.044, -0.095, 0], [0.056, 0.142, 0.034]);
    joint.rotation.z = x * 0.43;
    return joint;
  });
  return { pivot, body, flippers, tail };
}
export function makeSkis(parent: Group) {
  const rig = new Group(),
    teal = glaze(0x226b7e, 0.47),
    orange = glaze(0xf79b2f, 0.41),
    black = glaze(0x182534);
  parent.add(rig);
  for (const [i, x] of [-0.135, 0.135].entries()) {
    const points = [
      new Vector3(x, 0.036, -0.51),
      new Vector3(x, 0.03, -0.35),
      new Vector3(x, 0.026, 0.23),
      new Vector3(x, 0.04, 0.43),
      new Vector3(x, 0.105, 0.52),
    ];
    const curved = new Mesh(
      new TubeGeometry(new CatmullRomCurve3(points), 36, 0.045, 12, false),
      i === 0 ? teal : orange,
    );
    curved.scale.y = 0.53;
    rig.add(curved);
    for (const z of [-0.065, 0.105]) {
      const binding = new Mesh(new BoxGeometry(0.095, 0.055, 0.047), black);
      binding.position.set(x, 0.051, z);
      rig.add(binding);
    }
  }
  return rig;
}
