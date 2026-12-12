/** Hand-stitched pocket teddy. +Z faces forward; the origin is the center of the belly. */
import {
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from "three";

type Point = [number, number, number];
type Loft = { center: Point; scale: Point; tint: number; strands: number };
const fleece = 0xb68455;
const shorterFleece = 0xa87555;
const pomade = 0xd6ac80;
const seam = 0x70442e;

function napTexture(): CanvasTexture {
  const surface = document.createElement("canvas");
  surface.width = surface.height = 128;
  const ctx = surface.getContext("2d");
  if (!ctx) throw new Error("Can't create the teddy’s canvas nap");
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, 128, 128);
  let seed = 21261;
  function noise(): number {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  }
  for (let i = 0; i < 5400; i++) {
    ctx.strokeStyle = noise() > 0.53 ? "#eeeeee38" : "#21160940";
    const u = noise() * 128;
    const v = noise() * 128;
    const length = 1 + 3.8 * noise();
    ctx.lineWidth = 0.46 + noise() * 0.79;
    ctx.beginPath();
    ctx.moveTo(u, v);
    ctx.quadraticCurveTo(u + length * 0.6, v - 0.6, u + length, v + length * 0.92);
    ctx.stroke();
  }
  const texture = new CanvasTexture(surface);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(2, 2);
  return texture;
}

function strandMesh(lofts: Loft[]) {
  const coordinates: number[] = [];
  const colors: number[] = [];
  const color = new Color();
  let seed = 10437;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  for (const {
    center: [x, y, z],
    scale: [rx, ry, rz],
    tint,
    strands,
  } of lofts) {
    for (let i = 0; i < strands; i++) {
      const v = 2 * rand() - 1;
      const a = rand() * 2 * Math.PI;
      const radial = Math.sqrt(1 - v ** 2);
      const nx = radial * Math.sin(a);
      const nz = radial * Math.cos(a);
      const length = 0.0014 + 0.0036 * rand();
      const width = 0.00033 + rand() * 0.00035;
      const px = x + nx * rx;
      const py = y + v * ry;
      const pz = z + nz * rz;
      coordinates.push(
        px + Math.cos(a) * width,
        py,
        pz - Math.sin(a) * width,
        px - Math.cos(a) * width,
        py,
        pz + Math.sin(a) * width,
        px + nx * length + width,
        py + v * length - length * 0.2,
        pz + nz * length,
      );
      color.setHex(tint).multiplyScalar(0.86 + rand() * 0.27);
      for (let j = 0; j < 3; j++) colors.push(color.r, color.g, color.b);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(coordinates, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return new Mesh(
    geometry,
    new MeshStandardMaterial({
      vertexColors: true,
      side: DoubleSide,
      roughness: 0.96,
      metalness: 0,
      emissive: 0x9b6544,
      emissiveIntensity: 0.35,
    }),
  );
}

function softShapes(root: Group) {
  const cloth = new Map<number, MeshStandardMaterial>();
  const lofts: Loft[] = [];
  const nap = napTexture();
  const sphere = new SphereGeometry(1, 30, 22);
  function oval(at: Point, size: Point, tint: number, strands = 0) {
    let material = cloth.get(tint);
    if (!material) {
      material = new MeshStandardMaterial({
        color: tint,
        roughness: 0.98,
        bumpMap: nap,
        bumpScale: 0.004,
      });
      if (!cloth.size) {
        material.addEventListener("dispose", () => {
          nap.dispose();
        });
      }
      cloth.set(tint, material);
    }
    const item = addOval(root, sphere, material, at, size);
    if (strands) lofts.push({ center: at, scale: size, tint, strands });
    return item;
  }
  function finish(): void {
    root.add(strandMesh(lofts));
  }
  return { oval, finish, sphere };
}

function addOval(
  root: Group,
  sphere: SphereGeometry,
  material: MeshStandardMaterial,
  at: Point,
  size: Point,
): Mesh {
  const part = new Mesh(sphere, material);
  part.position.set(...at);
  part.scale.set(...size);
  root.add(part);
  return part;
}

function sew(root: Group, ink: MeshStandardMaterial, knots: Point[], thickness = 0.0011): void {
  const line = new CatmullRomCurve3(knots.map((point) => new Vector3(...point)));
  root.add(new Mesh(new TubeGeometry(line, 12, thickness, 5, false), ink));
}

function addTopstitch(root: Group): void {
  const cotton = new MeshStandardMaterial({ color: seam, roughness: 0.91 });
  for (const i of [-3, -2, -1, 0, 1, 2, 3]) {
    const y = 0.011 + i * 0.0105;
    const z = 0.067 - 0.002 * Math.abs(i);
    const x = -0.048 - Math.max(0, i) * 0.001;
    sew(root, cotton, [
      [x - 0.004, y - 0.003, z],
      [x, y, z + 0.0016],
      [x + 0.004, y + 0.003, z],
    ]);
  }
  for (const side of [-1, 1]) {
    sew(
      root,
      cotton,
      [
        [side * 0.051, -0.114, 0.073],
        [side * 0.068, -0.117, 0.083],
        [side * 0.082, -0.114, 0.073],
      ],
      0.00105,
    );
  }
}

function mouthPoint(x: number, y: number): Point {
  const radicand = 1 - (x / 0.055) ** 2 - ((y - 0.102) / 0.039) ** 2;
  return [x, y, 0.0665 + 0.043 * Math.sqrt(Math.max(0, radicand))];
}

function addFace(root: Group, sphere: SphereGeometry): void {
  const chocolate = new MeshStandardMaterial({ color: 0x352520, roughness: 0.64 });
  const oxblood = new MeshStandardMaterial({ color: 0x4a2417, roughness: 0.54 });
  const glass = new MeshStandardMaterial({ color: 0x2a1b14, roughness: 0.19 });
  const hint = new MeshStandardMaterial({ color: 0xffe9bf, roughness: 0.26 });
  const find = (mat: MeshStandardMaterial, pos: Point, size: Point) =>
    addOval(root, sphere, mat, pos, size);
  for (const side of [-1, 1]) {
    const pos = side * 0.039;
    find(oxblood, [pos, 0.139, 0.065], [0.0139, 0.0144, 0.008]);
    find(glass, [pos, 0.14, 0.07], [0.011, 0.012, 0.0073]);
    find(hint, [pos - 0.003, 0.145, 0.0765], [0.0024, 0.0024, 0.0016]);
  }
  find(chocolate, [0, 0.114, 0.103], [0.017, 0.0098, 0.0068]);
  sew(
    root,
    chocolate,
    [mouthPoint(0, 0.11), mouthPoint(0.0001, 0.098), mouthPoint(0.0001, 0.093)],
    0.0015,
  );
  sew(
    root,
    chocolate,
    [
      mouthPoint(-0.021, 0.096),
      mouthPoint(-0.008, 0.089),
      mouthPoint(0, 0.093),
      mouthPoint(0.009, 0.089),
      mouthPoint(0.022, 0.097),
    ],
    0.00135,
  );
}

export function makeCarriedTeddy(): Group {
  const bear = new Group();
  bear.name = "Teddy gift: carried plush";
  const { oval, finish, sphere } = softShapes(bear);
  oval([0, 0, -0.009], [0.08, 0.103, 0.065], fleece, 800);
  oval([0, -0.009, 0.047], [0.057, 0.065, 0.02], pomade, 330);
  oval([0, 0.127, -0.001], [0.095, 0.083, 0.07], fleece, 1080);
  oval([0, 0.102, 0.064], [0.055, 0.039, 0.043], pomade, 360);
  for (const side of [-1, 1]) {
    const earY = 0.195 + side * 0.005;
    oval([side * 0.069, earY, -0.011], [0.039, 0.04, 0.029], fleece, 400);
    oval([side * 0.072, earY + 0.002, 0.014], [0.026, 0.027, 0.013], shorterFleece, 200);
    oval([side * 0.075, -0.018, 0.013], [0.033, 0.059, 0.041], fleece, 350).rotation.z =
      side * 0.43;
    oval([side * 0.047, -0.1, 0.023], [0.04, 0.057, 0.046], fleece, 370).rotation.z = side * 0.13;
    oval([side * 0.063, -0.115, 0.063], [0.027, 0.033, 0.016], pomade, 120);
  }
  finish();
  addTopstitch(bear);
  addFace(bear, sphere);
  return bear;
}
