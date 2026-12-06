/** Small individually art-directed foregrounds, with real parallax and a feathered terrain edge. */
import {
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  type BufferGeometry,
} from "three";
import { roofRailsName } from "./aimSightline";
import { contactShadow, floorGrain } from "./dioramaFloor";
import type { LaunchSceneId } from "./launchScenes";

const palette: Record<LaunchSceneId, [number, number, number]> = {
  forest: [0x46442c, 0x42533a, 0x8b6250],
  street: [0x737744, 0x737744, 0x737744],
  empire: [0x62676c, 0x7b8083, 0xb8ab92],
  summit: [0x80734b, 0x43544c, 0xa0998d],
};

function matte(color: number): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness: 0.96 });
}
function piece(
  root: Group,
  geometry: BufferGeometry,
  material: MeshStandardMaterial,
  x: number,
  y: number,
  z: number,
): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  root.add(mesh);
  return mesh;
}

function feather(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Unable to create floor texture");
  const fill = context.createRadialGradient(64, 64, 42, 64, 64, 64);
  fill.addColorStop(0, "#fff");
  fill.addColorStop(0.58, "#aaa");
  fill.addColorStop(1, "#000");
  context.fillStyle = fill;
  context.fillRect(0, 0, 128, 128);
  return new CanvasTexture(canvas);
}

function forest(root: Group, tone: MeshStandardMaterial, stone: MeshStandardMaterial): void {
  const rock = new IcosahedronGeometry(0.22, 0);
  for (let i = 0; i < 31; i++) {
    const phi = i * 2.399;
    const radius = 1.85 + (i % 7) * 0.31;
    const x = Math.cos(phi) * radius;
    const z = Math.sin(phi) * radius - 0.35;
    const prop = piece(root, rock, i % 3 ? tone : stone, x, 0.015, z);
    prop.rotation.set(0.24 * i, 1.9 * i, 0.25);
    prop.scale.set(0.26 + (i % 4) * 0.13, 0.23, 0.64);
  }
}

function roof(root: Group, surface: MeshStandardMaterial, rail: MeshStandardMaterial): void {
  piece(root, new BoxGeometry(7.6, 0.21, 5.3), surface, 0, -0.13, -0.42);
  const strips = new BoxGeometry(6.95, 0.007, 0.017);
  for (let i = 0; i < 8; i++) piece(root, strips, rail, 0, 0.001, 1.67 - i * 0.59);
  const rails = new Group();
  rails.name = roofRailsName;
  root.add(rails);
  const cap = new BoxGeometry(0.18, 0.13, 4.8);
  const foot = new BoxGeometry(0.3, 0.32, 4.95);
  for (const side of [-1, 1]) {
    const edge = new Group();
    rails.add(edge);
    const x = side * 3.56;
    const first = side < 0;
    piece(edge, cap, rail, x, 0.74, -0.41);
    piece(edge, foot, surface, x, 0.09, -0.41);
    for (let i = 0; i < 7; i++)
      piece(edge, new BoxGeometry(0.065, 0.56, 0.06), rail, x, 0.43, 1.77 - i * 0.72);
    if (first) piece(edge, new BoxGeometry(0.36, 0.36, 0.36), rail, -2.83, 0.18, -2.3);
  }
  const rear = new Group();
  rails.add(rear);
  piece(rear, new BoxGeometry(6.95, 0.15, 0.2), rail, 0, 0.46, -2.92);
  for (let i = 0; i < 10; i++)
    piece(rear, new BoxGeometry(0.055, 0.44, 0.055), rail, -3.32 + 0.74 * i, 0.24, -2.92);
}

function summit(root: Group, stone: MeshStandardMaterial, scrub: MeshStandardMaterial): void {
  const rock = new IcosahedronGeometry(0.59, 0);
  for (let i = 0; i < 32; i++) {
    const angle = i * 2.399;
    const radius = 1.85 + (i % 9) * 0.38;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius - 0.7;
    const mesh = piece(root, rock, i % 4 ? stone : scrub, x, -0.075, z);
    mesh.rotation.set(i * 0.45, i, i * 0.38);
    mesh.scale.set(0.62 + (i % 4) * 0.25, 0.29 + (i % 5) * 0.16, 0.67 + (i % 3) * 0.19);
  }
}

/** The distant photograph is optional: these silhouettes keep the location readable offline. */
export function dioramaMeshes(
  id: LaunchSceneId,
  cutaway: boolean,
): { root: Group; dispose: () => void } {
  const root = new Group();
  root.name = id + " diorama foreground";
  const [base, plants, trim] = palette[id];
  const surface = matte(base);
  const green = matte(plants);
  const accent = matte(trim);
  const alpha = feather();
  const grains = floorGrain();
  if (id === "street" || id === "summit") grains.repeat.set(12, 12);
  const disposeShadow = cutaway ? undefined : contactShadow(root);
  const fading = new MeshStandardMaterial({
    color: base,
    alphaMap: alpha,
    map: grains,
    transparent: true,
    roughness: 0.98,
    depthWrite: false,
  });
  if (!cutaway && id !== "empire") {
    const slab = piece(root, new CircleGeometry(7.0, 64), fading, 0, -0.012, -0.6);
    slab.rotation.x = -Math.PI / 2;
  }
  if (id === "forest") forest(root, green, accent);
  if (id === "empire" && !cutaway) roof(root, surface, accent);
  if (id === "summit") summit(root, accent, green);
  return {
    root,
    dispose: () => {
      alpha.dispose();
      grains.dispose();
      disposeShadow?.();
    },
  };
}
