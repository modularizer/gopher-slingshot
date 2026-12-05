/** Models for the illustrated launch-to-impact landscape below the flight overview. */
import {
  BoxGeometry,
  BufferGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  type Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Shape,
  TorusGeometry,
  Vector3,
  type Material,
} from "three";
import { createLauncher } from "../gopher/launcherArt";
import type { CinematicImpact } from "../gopher/cinematicFlight";
import type { LaunchSceneId } from "../gopher/launchScenes";
import type { FlightOverviewLayout } from "./flightOverviewRoute";

const grass: Record<LaunchSceneId, number> = {
  street: 0x527750,
  forest: 0x406348,
  empire: 0x4b5962,
  summit: 0x77694f,
};

function matte(color: number): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color,
    roughness: 0.91,
    flatShading: true,
  });
}

function mesh<G extends BufferGeometry, M extends Material | Material[]>(
  root: Group,
  geometry: G,
  material: M,
  x: number,
  y: number,
  z: number,
): Mesh<G, M> {
  const item = new Mesh(geometry, material);
  item.position.set(x, y, z);
  root.add(item);
  return item;
}

function shape(length: number, width: number): Shape {
  const l = length / 2;
  const w = width / 2;
  const s = new Shape();
  s.moveTo(-l + 1.25, -w + 0.12);
  s.bezierCurveTo(-l + 2.8, -w - 0.05, -3.5, -w + 0.12, 0, -w + 0.06);
  s.bezierCurveTo(4, -w + 0.04, l - 1.8, -w - 0.04, l - 0.65, -w + 0.43);
  s.quadraticCurveTo(l - 0.05, -w + 0.8, l, -w + 1.7);
  s.bezierCurveTo(l + 0.12, -0.71, l + 0.03, w - 1.4, l - 0.42, w - 0.69);
  s.bezierCurveTo(l - 0.95, w + 0.11, 4.0, w - 0.08, 0, w);
  s.bezierCurveTo(-3.45, w - 0.03, -l + 1.2, w - 0.03, -l + 0.4, w - 0.64);
  s.quadraticCurveTo(-l - 0.02, w - 1.18, -l, w - 2.36);
  s.bezierCurveTo(-l - 0.1, -1.3, -l - 0.11, -w + 0.53, -l + 1.25, -w + 0.12);
  return s;
}

function terrain(root: Group, scenery: LaunchSceneId): void {
  const slab = shape(19, 8.92);
  const tiers = [
    [0, 0.155, grass[scenery], 0x426455],
    [-0.156, 0.19, 0x725d51, 0x655247],
    [-0.346, 0.235, 0x554347, 0x473d48],
    [-0.582, 0.134, 0x335265, 0x28394c],
  ] as const;
  for (const [top, depth, topColor, edge] of tiers) {
    const surface = mesh(
      root,
      new ExtrudeGeometry(slab, {
        depth,
        bevelEnabled: false,
        curveSegments: 22,
      }),
      [matte(topColor), matte(edge)],
      0,
      top - depth,
      0,
    );
    surface.rotation.x = -Math.PI / 2;
  }
  const underside = mesh(
    root,
    new ExtrudeGeometry(shape(19.22, 9.08), {
      depth: 0.06,
      bevelEnabled: false,
    }),
    matte(0x5799a3),
    0,
    -0.78,
    0,
  );
  underside.rotation.x = -Math.PI / 2;
}

function ribbon(root: Group): void {
  const river = new CatmullRomCurve3([
    new Vector3(-8.85, 0.022, -2.77),
    new Vector3(-6, 0.025, -2.96),
    new Vector3(-3.8, 0.025, -2.23),
    new Vector3(-0.2, 0.025, -2.52),
    new Vector3(2.9, 0.025, -2.04),
    new Vector3(6.0, 0.026, -2.83),
    new Vector3(8.84, 0.027, -2.62),
  ]);
  const positions: number[] = [];
  const center = river.getPoints(76);
  const offset = new Vector3();
  for (let i = 1; i < center.length; i++) {
    const a = center[i - 1];
    const b = center[i];
    if (!a || !b) continue;
    offset
      .subVectors(b, a)
      .set(-offset.z, 0, offset.x)
      .normalize()
      .multiplyScalar(0.23 + Math.sin(i * 0.113) ** 2 * 0.17);
    const p = a.clone().add(offset);
    const q = b.clone().add(offset);
    const r = b.clone().sub(offset);
    const s = a.clone().sub(offset);
    positions.push(...p, ...q, ...r, ...p, ...r, ...s);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  root.add(
    new Mesh(
      geometry,
      new MeshStandardMaterial({
        color: 0x3a98a8,
        roughness: 0.51,
        metalness: 0.15,
        side: DoubleSide,
      }),
    ),
  );
  const streak = new BoxGeometry(0.31, 0.009, 0.019);
  const glow = new MeshBasicMaterial({
    color: 0x92d8dd,
    transparent: true,
    opacity: 0.46,
  });
  for (let i = 1; i < 24; i++) {
    const at = river.getPoint(i / 24.4);
    const trail = mesh(root, streak, glow, at.x + 0.08, 0.038, at.z + Math.sin(i * 4.7) * 0.16);
    trail.rotation.y = Math.sin(i * 1.3) * 0.27;
  }
}

function tree(root: Group, x: number, z: number, size: number, evergreen: boolean): void {
  const trunk = matte(0x7d5540);
  const lower = matte(evergreen ? 0x2d644e : 0x5d8959);
  const upper = matte(evergreen ? 0x4c8862 : 0x80a76a);
  mesh(
    root,
    new CylinderGeometry(0.037 * size, 0.052 * size, 0.48 * size, 6),
    trunk,
    x,
    0.24 * size,
    z,
  );
  if (evergreen) {
    mesh(root, new ConeGeometry(0.29 * size, 0.43 * size, 7), lower, x, 0.55 * size, z);
    mesh(root, new ConeGeometry(0.21 * size, 0.42 * size, 7), upper, x, 0.75 * size, z);
  } else {
    const crown = mesh(
      root,
      new IcosahedronGeometry(0.24 * size, 1),
      lower,
      x - 0.05,
      0.56 * size,
      z,
    );
    crown.scale.y = 0.94;
    mesh(root, new IcosahedronGeometry(0.18 * size, 1), upper, x + 0.06, 0.69 * size, z - 0.07);
  }
}

function sitePlate(root: Group, at: Vector3, scenery: LaunchSceneId, launcher: string): void {
  const deck = matte(scenery === "empire" ? 0x8a99a4 : 0x86a475);
  const stage = mesh(root, new CylinderGeometry(0.95, 1.1, 0.125, 28), deck, at.x, 0.063, at.z);
  stage.rotation.y = 0.12;
  const { root: rig } = createLauncher(launcher);
  rig.scale.setScalar(0.49);
  rig.position.set(at.x - 0.1, 0.125, at.z);
  rig.rotation.y = -Math.PI / 2;
  rig.name = "Miniature launch slingshot";
  root.add(rig);
  if (scenery === "empire") {
    const ledge = matte(0xb7bec5);
    mesh(root, new BoxGeometry(1.35, 0.08, 0.065), ledge, at.x, 0.28, at.z - 0.65);
    mesh(root, new BoxGeometry(0.065, 0.08, 0.81), ledge, at.x - 0.65, 0.28, at.z - 0.25);
  } else if (scenery === "summit") {
    const stone = matte(0xa39887);
    for (let i = 0; i < 9; i++) {
      const angle = i * 2.399;
      const chip = mesh(
        root,
        new IcosahedronGeometry(0.22 + (i % 4) * 0.09, 0),
        stone,
        at.x + Math.cos(angle) * 1.46,
        0.12,
        at.z + Math.sin(angle) * 1.6,
      );
      chip.scale.y = 0.62;
    }
  } else {
    const pines = scenery === "forest";
    for (let i = 0; i < 7; i++) {
      const phi = 0.6 + i * 2.399;
      tree(
        root,
        at.x + Math.cos(phi) * (1.25 + (i % 3) * 0.27),
        at.z + 0.32 + Math.sin(phi) * (1.55 + (i % 4) * 0.39),
        0.65 + (i % 3) * 0.18,
        pines,
      );
    }
  }
}

function houses(root: Group, impact: Vector3, buildingImpact: boolean): void {
  const walls = [matte(0x8c8590), matte(0xc1a280), matte(0x758a9c), matte(0xbe8d7f)];
  const roof = matte(0x637481);
  const window = new MeshBasicMaterial({ color: 0xe9cd91 });
  const plane = new BoxGeometry(0.045, 0.055, 0.006);
  for (let i = 0; i < 10; i++) {
    const z = (i % 2 === 0 ? -1 : 1) * (1.17 + (i % 3) * 0.36);
    const x = impact.x - 2.57 + Math.floor(i / 2) * 0.65;
    if (buildingImpact && x > impact.x - 0.7 && Math.abs(z) < 1.2) continue;
    const height = 0.24 + ((i * 3) % 5) * 0.13;
    const siding = walls[i % walls.length] ?? roof;
    mesh(root, new BoxGeometry(0.43, height, 0.4), siding, x, height / 2, z);
    mesh(root, new BoxGeometry(0.49, 0.072, 0.46), roof, x, height + 0.03, z);
    for (let level = 0; level < Math.floor(height / 0.14); level++) {
      for (const shift of [-0.12, 0.06])
        mesh(root, plane, window, x + shift, level * 0.1 + 0.11, z + 0.203);
    }
  }
}

function landing(root: Group, impact: Vector3, type: CinematicImpact): void {
  houses(root, impact, type === "building");
  if (type === "building") {
    const elevation = impact.y;
    mesh(
      root,
      new BoxGeometry(0.95, elevation * 0.9, 1.18),
      matte(0xbb8381),
      impact.x,
      elevation * 0.45,
      impact.z,
    );
    mesh(
      root,
      new BoxGeometry(1.04, elevation * 0.1, 1.23),
      matte(0x635a69),
      impact.x,
      elevation * 0.95,
      impact.z,
    );
  } else {
    const patch = mesh(
      root,
      new CircleGeometry(0.71, 40),
      new MeshBasicMaterial({
        color: 0xa38763,
        transparent: true,
        opacity: 0.74,
      }),
      impact.x,
      0.027,
      impact.z,
    );
    patch.rotation.x = -Math.PI / 2;
  }
  const marker = new MeshBasicMaterial({ color: 0xffa081 });
  for (const radius of [0.33, 0.59]) {
    const ring = mesh(
      root,
      new TorusGeometry(radius, 0.021, 7, 40),
      marker,
      impact.x,
      impact.y + 0.046,
      impact.z,
    );
    ring.rotation.x = Math.PI / 2;
  }
  const beacon = new MeshBasicMaterial({
    color: 0xffbd9d,
    transparent: true,
    opacity: 0.44,
  });
  mesh(
    root,
    new ConeGeometry(0.15, 0.32, 28),
    beacon,
    impact.x,
    impact.y + 0.24,
    impact.z,
  ).rotation.z = Math.PI;
}

/** A cohesive miniature landscape, with the roof or ground placed at true contact height. */
export function addOverviewDiorama(
  root: Group,
  layout: FlightOverviewLayout,
  scenery: LaunchSceneId,
  launcher: string,
  impact: CinematicImpact,
): void {
  terrain(root, scenery);
  ribbon(root);
  sitePlate(root, layout.start, scenery, launcher);
  const wood = new Vector3();
  for (let i = 0; i < 19; i++) {
    wood.set(-4.9 + i * 0.5, 0, -0.28 + Math.sin(i * 4.1) * 1.54);
    tree(root, wood.x, wood.z, 0.5 + (i % 4) * 0.11, i % 3 !== 1);
  }
  landing(root, layout.impact, impact);
}
