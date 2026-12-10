/** A small underground work crew that wasn't expecting rush-hour traffic. */
import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

type XYZ = readonly [number, number, number];

function place(
  parent: Group,
  shape: BufferGeometry,
  paint: Material,
  position: XYZ,
  scale: XYZ,
): Mesh {
  const mesh = new Mesh(shape, paint);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  parent.add(mesh);
  return mesh;
}

function paint(color: number): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness: 0.76 });
}

// Build crisp lettering as physical geometry; no texture or late asset load.
const glyphs = [
  [
    [0, 2, 2, 2],
    [0, 2, 0, 1],
    [0, 1, 2, 1],
    [2, 1, 2, 0],
    [0, 0, 2, 0],
  ],
  [
    [0, 2, 2, 2],
    [1, 2, 1, 0],
  ],
  [
    [0, 0, 0, 2],
    [0, 2, 2, 2],
    [2, 2, 2, 0],
    [2, 0, 0, 0],
  ],
  [
    [0, 0, 0, 2],
    [0, 2, 2, 2],
    [2, 2, 2, 1],
    [2, 1, 0, 1],
  ],
] as const;

function stopLetters(): BufferGeometry {
  const parts = glyphs.flatMap((segments, index) =>
    segments.map(([x1, y1, x2, y2]) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const stroke = new BoxGeometry(Math.hypot(dx, dy) * 0.031 + 0.012, 0.012, 0.008);
      stroke.rotateZ(Math.atan2(dy, dx));
      return stroke.translate(
        (index * 3.1 + (x1 + x2) / 2 - 5.65) * 0.031,
        (y1 + y2 - 2) * 0.02,
        0.029,
      );
    }),
  );
  const result = mergeGeometries(parts);
  parts.forEach((part) => {
    part.dispose();
  });
  return result;
}

function makePaddle(parent: Group): Group {
  const paddle = new Group();
  paddle.position.set(0.35, 0.31, 0.19);
  parent.add(paddle);
  const plate = new CylinderGeometry(1, 1, 1, 8);
  const white = new MeshBasicMaterial({ color: 0xfff0d4 });
  const red = new MeshBasicMaterial({ color: 0xc53224 });
  const front = place(paddle, plate, white, [0, 0.34, 0], [0.24, 0.026, 0.24]);
  const face = place(paddle, plate, red, [0, 0.34, 0.016], [0.214, 0.013, 0.214]);
  front.rotation.x = face.rotation.x = Math.PI / 2;
  place(paddle, stopLetters(), white, [0, 0.34, 0], [1, 1, 1]);
  place(
    paddle,
    new CylinderGeometry(1, 1, 1, 8),
    paint(0x735039),
    [0, 0.05, 0],
    [0.023, 0.6, 0.023],
  );
  return paddle;
}

function makeMole(parent: Group) {
  const body = new Group();
  const head = new Group();
  head.position.y = 0.64;
  parent.add(body);
  body.add(head);
  const sphere = new SphereGeometry(1, 12, 8);
  const box = new BoxGeometry(1, 1, 1);
  const fur = paint(0x62546d);
  const skin = paint(0xe3a797);
  const vest = paint(0xf68538);
  const hat = paint(0xffc843);
  const stripe = paint(0xffeb94);
  const dark = paint(0x282538);
  const round = (group: Group, coat: Material, at: XYZ, size: XYZ) =>
    place(group, sphere, coat, at, size);
  round(body, vest, [0, 0.32, 0], [0.3, 0.34, 0.21]);
  round(head, fur, [0, 0.025, 0.015], [0.29, 0.242, 0.24]);
  round(head, skin, [0, -0.068, 0.225], [0.16, 0.091, 0.11]);
  round(head, skin, [0, -0.038, 0.32], [0.064, 0.045, 0.045]);
  round(head, hat, [0, 0.188, 0.06], [0.315, 0.045, 0.266]);
  round(head, hat, [0, 0.198, 0.005], [0.252, 0.143, 0.218]);
  round(head, stripe, [0, 0.248, 0.192], [0.035, 0.075, 0.025]);
  for (const sign of [-1, 1]) {
    round(body, fur, [sign * 0.305, 0.27, 0.1], [0.09, 0.17, 0.093]).rotation.z = -sign * 0.68;
    round(body, dark, [sign * 0.15, 0.035, 0.13], [0.12, 0.065, 0.175]);
    round(head, dark, [sign * 0.106, 0.04, 0.239], [0.032, 0.045, 0.019]);
    round(head, stripe, [sign * 0.1, 0.055, 0.254], [0.01, 0.013, 0.006]);
    place(body, box, stripe, [sign * 0.125, 0.33, 0.193], [0.035, 0.28, 0.018]);
  }
  return { body, head, paddle: makePaddle(body) };
}

function isMesh(node: Object3D): node is Mesh {
  return node instanceof Mesh;
}

/** Anchor to a fixed centerline sample. Opening the cutaway reveals the work crew, not vice versa. */
export function createTunnelWorkCrew(parent: Group) {
  const root = new Group();
  root.name = "Tunnel work crew";
  root.visible = false;
  parent.add(root);
  const { body, head, paddle } = makeMole(root);
  const cross = new Vector3();
  const materials = new Set<Material>();
  const geometries = new Set<BufferGeometry>();
  root.traverse((node) => {
    if (!isMesh(node)) return;
    geometries.add(node.geometry);
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      materials.add(material);
    }
  });

  return {
    root,
    update(relativeSeconds: number, anchor: Vector3, direction: Vector3): void {
      const t = relativeSeconds;
      root.visible = t >= -0.8 && t <= 1.15;
      if (!root.visible) return;
      cross.set(-direction.z, 0, direction.x);
      if (cross.lengthSq() < 1e-8) cross.set(1, 0, 0);
      cross.normalize();
      root.position.copy(anchor).addScaledVector(cross, -0.46);
      root.position.y -= 0.31;
      root.rotation.y = Math.atan2(cross.x, cross.z);
      const startle = Math.max(0, t + 0.1);
      const wobble = Math.sin(startle * 24) * Math.exp(-startle * 4.4);
      const spinTime = Math.min(1, startle / 0.78);
      const spin = 1 - (1 - spinTime) ** 3;
      body.position.y = Math.sin(Math.min(1, startle * 4) * Math.PI) * 0.1;
      body.rotation.z = 0.1 * wobble;
      head.rotation.y = -0.35 + Math.min(0.7, startle * 2.8);
      head.rotation.x = -0.1 * wobble;
      paddle.rotation.y = Math.PI * 4 * spin;
      paddle.rotation.z = -0.16 + 0.46 * wobble;
    },
    dispose(): void {
      root.removeFromParent();
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
    },
  };
}
