/** Build a lacquered, pressed-metal tin, hinged lid, printed art and a thoroughly real dirt clod. */
import {
  BufferGeometry,
  CanvasTexture,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  type Material,
} from "three";
import { contactShadow } from "../../gopher/dioramaFloor";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const width = 0.64;
const depth = 0.395;

function label(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 300;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Cannot paint the mint tin label.");
  const green = ctx.createLinearGradient(12, 0, 498, 300);
  green.addColorStop(0, "#245843");
  green.addColorStop(0.6, "#114234");
  green.addColorStop(1, "#193a32");
  ctx.fillStyle = green;
  ctx.fillRect(0, 0, 512, 300);
  ctx.lineWidth = 7;
  ctx.strokeStyle = "#dec995";
  ctx.beginPath();
  ctx.roundRect(12, 12, 488, 276, 26);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(24, 24, 464, 252, 18);
  ctx.stroke();
  printLabel(ctx);
  const paint = new CanvasTexture(canvas);
  paint.colorSpace = SRGBColorSpace;
  paint.anisotropy = 4;
  return paint;
}

function printLabel(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = "#f5e4b8";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 125px Georgia, serif";
  ctx.fillText("DIRT", 256, 127, 372);
  ctx.font = "bold 61px Georgia, serif";
  ctx.fillText("M I N T S", 256, 210, 408);
  ctx.font = "bold 19px sans-serif";
  ctx.fillText("F R E S H L Y   D U G", 256, 255, 425);
  ctx.font = "30px Georgia, serif";
  ctx.fillText("✦", 256, 44);
}

function enclose(parent: Group, size: [number, number, number], y: number, paint: Material): Mesh {
  const cube = new Mesh(new RoundedBoxGeometry(...size, 2, 0.021), paint);
  cube.position.y = y;
  parent.add(cube);
  return cube;
}

function metalTin(lid: Group) {
  const brass = new MeshStandardMaterial({ color: 0xceb378, metalness: 0.69, roughness: 0.28 });
  const enamel = new MeshStandardMaterial({ color: 0x237160, metalness: 0.28, roughness: 0.31 });
  const cream = new MeshStandardMaterial({ color: 0xe8cf94, metalness: 0.32, roughness: 0.56 });
  const box = new Group();
  enclose(box, [width, 0.1, depth], 0.058, enamel);
  enclose(box, [width * 0.997, 0.034, depth * 1.015], 0.098, brass);
  enclose(box, [width * 0.9, 0.019, depth * 0.84], 0.118, cream);
  const hinge = new Group();
  hinge.position.set(0, 0.117, -depth / 2 + 0.018);
  lid.position.z = depth / 2 - 0.018;
  enclose(lid, [width + 0.016, 0.057, depth + 0.014], 0.031, brass);
  enclose(lid, [width - 0.005, 0.034, depth - 0.008], 0.057, enamel);
  hinge.add(lid);
  box.add(hinge);
  return { box, hinge };
}

function attachPrint(lid: Group, texture: CanvasTexture): void {
  const geometry = new PlaneGeometry(width * 0.9, depth * 0.83);
  const paint = new MeshBasicMaterial({ map: texture, toneMapped: false });
  const outer = new Mesh(geometry, paint);
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = 0.075;
  const inner = new Mesh(geometry, paint);
  inner.rotation.x = Math.PI / 2;
  inner.position.y = 0.001;
  lid.add(outer, inner);
}

function dirtClod(): Group {
  const dirt = new Group();
  const lump = new Mesh(
    new IcosahedronGeometry(0.094, 1),
    new MeshStandardMaterial({ color: 0x624326, roughness: 1, flatShading: true }),
  );
  lump.scale.set(1.08, 0.73, 0.85);
  dirt.add(lump);
  const grit = new IcosahedronGeometry(0.015, 0);
  const wheat = new MeshStandardMaterial({ color: 0xa68357, roughness: 1 });
  for (let i = 0; i < 11; i++) {
    const phi = i * 2.4;
    const pebble = new Mesh(grit, wheat);
    const y = (i / 10) * 2 - 1;
    pebble.position.set(Math.cos(phi) * 0.088, y * 0.054, Math.sin(phi) * 0.067);
    pebble.rotation.y = phi;
    dirt.add(pebble);
  }
  return dirt;
}

/** Movable prop and reusable geometry, all owned by one replay instance. */
export function createMintTin() {
  const root = new Group();
  root.name = "Dirt Mints gag";
  const lid = new Group();
  const { box, hinge } = metalTin(lid);
  const texture = label();
  attachPrint(lid, texture);
  const dirt = dirtClod();
  const shadow = new Group();
  const disposeShadow = contactShadow(shadow);
  root.add(shadow, box, dirt);
  return {
    root,
    box,
    hinge,
    dirt,
    shadow,
    dispose(): void {
      const shapes = new Set<{ dispose(): void }>();
      const paint = new Set<Material>();
      root.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        const geometry: unknown = node.geometry;
        if (isGeometry(geometry)) shapes.add(geometry);
        const materials: unknown = node.material;
        for (const item of Array.isArray(materials) ? materials : [materials]) {
          if (isMaterial(item)) paint.add(item);
        }
      });
      for (const item of shapes) item.dispose();
      for (const item of paint) item.dispose();
      texture.dispose();
      disposeShadow();
      root.removeFromParent();
    },
  };
}

function isGeometry(value: unknown): value is { dispose(): void } {
  return value instanceof BufferGeometry;
}

function isMaterial(value: unknown): value is Material {
  return value instanceof MeshStandardMaterial || value instanceof MeshBasicMaterial;
}
