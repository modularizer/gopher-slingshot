/** Connect the entry and exit openings to the meadow above the exposed soil. */
import {
  BufferGeometry,
  type CanvasTexture,
  CircleGeometry,
  DoubleSide,
  Float32BufferAttribute,
  type Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Path,
  RingGeometry,
  Shape,
  ShapeGeometry,
  type Vector3,
} from "three";
import { tunnelPopSeconds, type TunnelRoute } from "./cinematicTunnelPath";

type TopPoint = readonly [x: number, z: number];

function roughCircle(path: Path, x: number, z: number, radius: number, reversed = false): void {
  for (let i = 0; i <= 40; i++) {
    const theta = ((i * Math.PI * 2) / 40) * (reversed ? -1 : 1);
    const r = radius * (1 + Math.cos(theta * 3 + 0.7) * 0.07 + Math.sin(theta * 7) * 0.039);
    const px = x + Math.cos(theta) * r;
    const pz = -z + Math.sin(theta) * r * 1.12;
    if (i === 0) path.moveTo(px, pz);
    else path.lineTo(px, pz);
  }
  path.closePath();
}

function grassPatch(
  root: Group,
  contour: readonly TopPoint[],
  surface: number,
  material: MeshStandardMaterial,
  opening?: Vector3,
): void {
  const shape = new Shape();
  contour.forEach(([x, z], i) => {
    if (i === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();
  if (opening) {
    const hole = new Path();
    roughCircle(hole, opening.x, opening.z, 0.46, true);
    shape.holes.push(hole);
  }
  const top = new Mesh(new ShapeGeometry(shape), material);
  top.position.y = surface;
  top.rotation.x = -Math.PI / 2;
  root.add(top);
}

function entrance(root: Group, at: Vector3, grass: MeshStandardMaterial) {
  const plugs = new Mesh(new CircleGeometry(0.53, 38), grass);
  plugs.position.copy(at);
  plugs.position.y += 0.004;
  plugs.rotation.x = -Math.PI / 2;
  plugs.scale.y = 1.12;

  const rim = new Mesh(
    new RingGeometry(0.41, 0.53, 38),
    new MeshStandardMaterial({
      color: 0x755339,
      roughness: 0.96,
      side: DoubleSide,
    }),
  );
  rim.position.copy(at);
  rim.position.y += 0.008;
  rim.rotation.x = -Math.PI / 2;
  rim.scale.y = 1.12;

  const shape = new Shape();
  roughCircle(shape, 0, 0, 0.45);
  const hole = new Mesh(
    new ShapeGeometry(shape),
    new MeshStandardMaterial({
      color: 0x332624,
      roughness: 1,
      side: DoubleSide,
    }),
  );
  hole.position.copy(at);
  hole.position.y -= 0.018;
  hole.rotation.x = -Math.PI / 2;
  root.add(plugs, rim, hole);
  return (open: boolean): void => {
    plugs.visible = !open;
    rim.visible = hole.visible = open;
  };
}

function distantRidges(root: Group, left: number, end: number, surface: number): void {
  for (let band = 0; band < 3; band++) {
    const positions: number[] = [];
    const x = left - 12 - band * 4;
    const ridge = (z: number): number =>
      surface +
      band * 0.43 +
      0.1 +
      Math.sin(z * 0.22 + band * 2) ** 2 * (0.4 + band * 0.48) +
      Math.sin(z * 0.13 + band) * 0.29;
    for (let i = 0; i < 63; i++) {
      const a = end + 25 - (i * 99) / 63;
      const b = a - 99 / 63;
      positions.push(
        x,
        surface - 1,
        a,
        x,
        ridge(a),
        a,
        x,
        ridge(b),
        b,
        x,
        surface - 1,
        a,
        x,
        ridge(b),
        b,
        x,
        surface - 1,
        b,
      );
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    const material = new MeshBasicMaterial({
      color: [0x819068, 0x8f9b7b, 0x9ba99a][band] ?? 0x879172,
      side: DoubleSide,
    });
    root.add(new Mesh(geometry, material));
  }
}

export function createTunnelSurface(
  root: Group,
  route: TunnelRoute,
  face: number,
  front: number,
  far: number,
  texture?: CanvasTexture,
) {
  const grass = new MeshStandardMaterial({
    color: 0x767a45,
    map: texture ?? null,
    roughness: 0.95,
    side: DoubleSide,
  });
  const y = route.surface;
  const ent = route.entry.z;
  const ext = route.exit.z;
  grassPatch(
    root,
    [
      [face, front],
      [face - 42, front + 14],
      [face - 42, far - 14],
      [face, far],
    ],
    y,
    grass,
  );
  grassPatch(
    root,
    [
      [face + 0.02, ent + 4.1],
      [face + 5.4, ent + 4.1],
      [face + 5.5, ent + 0.38],
      [face + 2.58, ent - 0.7],
      [face + 0.9, ent - 1.03],
      [face + 0.02, ent - 1.08],
    ],
    y + 0.001,
    grass,
    route.entry,
  );
  grassPatch(
    root,
    [
      [face + 0.02, ext + 0.87],
      [face + 2.48, ext + 0.87],
      [face + 4.4, ext + 0.55],
      [face + 9.4, ext - 1.7],
      [face + 18, far - 12],
      [face + 0.02, far - 12],
    ],
    y + 0.001,
    grass,
    route.exit,
  );
  distantRidges(root, face, ent, y);
  const openEntry = entrance(root, route.entry, grass);
  const openExit = entrance(root, route.exit, grass);
  return (seconds: number): void => {
    openEntry(seconds >= 0.09);
    openExit(seconds >= tunnelPopSeconds - 0.09);
  };
}
