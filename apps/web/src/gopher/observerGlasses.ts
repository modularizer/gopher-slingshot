/** Fit real glasses to Classic's posed eye mesh in the head bone's coordinate system. */
import {
  Box3,
  CatmullRomCurve3,
  CircleGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  TorusGeometry,
  TubeGeometry,
  Vector3,
  type Object3D,
} from "three";

function isMesh(value: Object3D): value is Mesh {
  return value instanceof Mesh;
}

function eyeBoxes(root: Object3D, head: Object3D): readonly [Box3, Box3] {
  root.updateMatrixWorld(true);
  const inverseHead = new Matrix4().copy(head.matrixWorld).invert();
  const toHead = new Matrix4();
  const point = new Vector3();
  const boxes = [new Box3(), new Box3()] as const;
  root.traverse((part) => {
    if (!isMesh(part) || !/White.*sclera/i.test(part.name)) return;
    toHead.multiplyMatrices(inverseHead, part.matrixWorld);
    const positions = part.geometry.getAttribute("position");
    for (let i = 0; i < positions.count; i++) {
      part.getVertexPosition(i, point).applyMatrix4(toHead);
      boxes[point.x < 0 ? 0 : 1].expandByPoint(point);
    }
  });
  return boxes;
}

function framePart(
  group: Group,
  center: Vector3,
  radius: Vector3,
  paint: MeshStandardMaterial,
): void {
  const rim = new Mesh(new TorusGeometry(1, 0.103, 14, 48), paint);
  rim.name = "Glasses rim";
  rim.position.copy(center);
  rim.scale.set(radius.x, radius.y, 0.165);
  group.add(rim);

  const lens = new Mesh(
    new CircleGeometry(0.93, 48),
    new MeshBasicMaterial({
      color: 0xb7e6ee,
      transparent: true,
      opacity: 0.09,
      depthWrite: false,
    }),
  );
  lens.position.copy(center).add(new Vector3(0, 0, -0.01));
  lens.scale.set(radius.x, radius.y, 1);
  group.add(lens);
}

function line(
  group: Group,
  points: Vector3[],
  thickness: number,
  paint: MeshStandardMaterial,
): void {
  const curve = new CatmullRomCurve3(points);
  group.add(new Mesh(new TubeGeometry(curve, 18, thickness, 10), paint));
}

export function attachObserverGlasses(root: Object3D): Group {
  const head = root.getObjectByName("Head");
  if (!head) throw new Error("Observer gopher is missing its head bone");
  const [left, right] = eyeBoxes(root, head);
  if (left.isEmpty() || right.isEmpty())
    throw new Error("Observer gopher is missing its two eye surfaces");

  const frames = new Group();
  frames.name = "Observer eyeglasses";
  frames.userData.eyeAnchors = ["left", "right"];
  const ink = new MeshStandardMaterial({
    color: 0x17343c,
    metalness: 0.18,
    roughness: 0.35,
  });
  const brass = new MeshStandardMaterial({
    color: 0xc49346,
    metalness: 0.37,
    roughness: 0.38,
  });
  const rims = [left, right].map((eye, index) => {
    const center = eye.getCenter(new Vector3());
    center.z = eye.max.z + 0.056;
    const radius = eye.getSize(new Vector3()).multiplyScalar(0.62);
    radius.x = Math.max(0.126, radius.x);
    radius.y = Math.max(0.157, radius.y);
    const side = index === 0 ? -1 : 1;
    framePart(frames, center, radius, ink);
    const hinge = new Vector3(center.x + side * radius.x, center.y + 0.025, center.z);
    const pin = new Mesh(new TorusGeometry(0.022, 0.009, 8, 16), brass);
    pin.position.copy(hinge).add(new Vector3(0, 0, 0.013));
    frames.add(pin);
    line(
      frames,
      [
        hinge,
        new Vector3(hinge.x + side * 0.048, hinge.y + 0.013, hinge.z - 0.16),
        new Vector3(hinge.x + side * 0.105, hinge.y + 0.036, hinge.z - 0.45),
        new Vector3(hinge.x + side * 0.05, hinge.y - 0.012, hinge.z - 0.61),
      ],
      0.016,
      ink,
    );
    return { center, radius };
  });
  const a = rims[0];
  const b = rims[1];
  if (!a || !b) throw new Error("Observer glasses need two rims");
  const y = (a.center.y + b.center.y) / 2 + 0.04;
  const z = Math.max(a.center.z, b.center.z) + 0.012;
  line(
    frames,
    [
      new Vector3(a.center.x + a.radius.x * 0.97, y, z),
      new Vector3((a.center.x + b.center.x) / 2, y + 0.043, z + 0.012),
      new Vector3(b.center.x - b.radius.x * 0.97, y, z),
    ],
    0.017,
    brass,
  );
  head.add(frames);
  return frames;
}
