/** Original flying espresso kiosk, prop cup and foam. All geometry is generated locally. */
import {
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  type BufferGeometry,
  type Material,
  type Object3D,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const teal = () => new MeshStandardMaterial({ color: "#235c61", roughness: 0.35, metalness: 0.27 });
const gold = () => new MeshStandardMaterial({ color: "#c69558", roughness: 0.25, metalness: 0.63 });
const cream = () => new MeshStandardMaterial({ color: "#fae3b7", roughness: 0.62 });
export const coat = (color: string) => new MeshStandardMaterial({ color, roughness: 0.53 });

function part(
  root: Object3D,
  geo: BufferGeometry,
  material: Material,
  x: number,
  y: number,
  z: number,
) {
  const mesh = new Mesh(geo, material);
  mesh.position.set(x, y, z);
  root.add(mesh);
  return mesh;
}

export function box(
  root: Object3D,
  size: [number, number, number],
  mat: Material,
  x: number,
  y: number,
  z: number,
  r = 0.05,
) {
  return part(root, new RoundedBoxGeometry(...size, 3, r), mat, x, y, z);
}

function signTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Coffee enamel texture unavailable");
  const shine = ctx.createLinearGradient(0, 0, 0, 256);
  shine.addColorStop(0, "#28606c");
  shine.addColorStop(1, "#133940");
  ctx.fillStyle = shine;
  ctx.fillRect(0, 0, 1024, 256);
  for (const [inset, line] of [
    [15, 5],
    [27, 1],
  ] as const) {
    ctx.strokeStyle = "#e4b779";
    ctx.lineWidth = line;
    ctx.beginPath();
    ctx.roundRect(inset, inset, 1024 - inset * 2, 256 - inset * 2, 35);
    ctx.stroke();
  }
  ctx.textAlign = "center";
  ctx.font = "900 100px Georgia";
  ctx.letterSpacing = "9px";
  ctx.fillStyle = "#fff0cb";
  ctx.fillText("CLOUD CUP", 512, 134);
  ctx.font = "600 28px sans-serif";
  ctx.letterSpacing = "7px";
  ctx.fillStyle = "#ffcd84";
  ctx.fillText("FLY-THROUGH ESPRESSO", 512, 195);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function fan(
  parent: Group,
  x: number,
  z: number,
  shell: Material,
  brass: Material,
  metal: Material,
  lamp: Material,
) {
  const root = new Group();
  parent.add(root);
  root.position.set(x, 0.65, z);
  box(parent, [0.79, 0.18, 0.38], shell, x * 0.84, 0.66, z, 0.07);
  const duct = part(
    root,
    new LatheGeometry(
      [
        [0.41, -0.1],
        [0.49, -0.14],
        [0.56, -0.07],
        [0.57, 0.04],
        [0.54, 0.15],
        [0.47, 0.18],
        [0.42, 0.12],
        [0.41, -0.1],
      ].map(([r, y]) => new Vector2(r, y)),
      46,
    ),
    shell,
    0,
    0,
    0,
  );
  duct.rotation.y = 0.45;
  for (const [y, r] of [
    [0.15, 0.49],
    [-0.085, 0.5],
  ] as const) {
    part(root, new TorusGeometry(r, 0.031, 9, 48), brass, 0, y, 0).rotation.x = Math.PI / 2;
  }
  const rotor = new Group();
  root.add(rotor);
  for (let i = 0; i < 6; i++) {
    const blade = new Group();
    blade.rotation.y = (i * Math.PI) / 3;
    rotor.add(blade);
    const b = box(blade, [0.37, 0.023, 0.11], metal, 0.223, 0.027, 0, 0.03);
    b.rotation.set(0.27, 0.21, 0);
  }
  part(root, new CylinderGeometry(0.108, 0.12, 0.16, 20), brass, 0, 0.055, 0);
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    part(
      root,
      new SphereGeometry(0.023, 8, 6),
      lamp,
      0.518 * Math.cos(a),
      0.13,
      0.518 * Math.sin(a),
    );
  }
  return rotor;
}

function espresso(root: Group, brass: Material, ivory: Material, dark: Material) {
  box(root, [0.7, 0.46, 0.35], brass, 1.02, 1.45, 0.12, 0.065);
  box(root, [0.68, 0.08, 0.32], ivory, 1.02, 1.67, 0.11, 0.025);
  box(root, [0.62, 0.1, 0.16], dark, 1.02, 1.28, 0.26, 0.04);
  for (const x of [0.86, 1.13]) {
    part(root, new CylinderGeometry(0.054, 0.054, 0.12, 14), brass, x, 1.48, 0.35).rotation.x =
      Math.PI / 2;
    box(root, [0.16, 0.037, 0.04], dark, x + 0.045, 1.44, 0.405, 0.015);
  }
  for (const x of [0.86, 1.12, 1.3])
    part(root, new SphereGeometry(0.03, 12, 8), ivory, x, 1.58, 0.302);
  part(root, new TorusGeometry(0.085, 0.022, 12, 24), brass, 1.34, 1.34, 0.28);
}

export function buildKiosk() {
  const root = new Group();
  root.name = "Cloud Cup · flight espresso kiosk";
  const shell = teal(),
    brass = gold(),
    ivory = cream(),
    dark = coat("#273438"),
    brassDark = coat("#75674a");
  const light = new MeshBasicMaterial({ color: "#ffd088", toneMapped: false });
  const mint = new MeshBasicMaterial({ color: "#b9f8dd", toneMapped: false });
  box(root, [4.43, 0.46, 2.32], shell, 0, 0.43, -0.38, 0.19);
  box(root, [4.28, 0.16, 2.14], brass, 0, 0.26, -0.38, 0.07);
  box(root, [4.37, 0.78, 1.9], shell, 0, 0.85, -0.48, 0.12);
  box(root, [4.5, 0.16, 2.1], brass, 0, 1.198, -0.47, 0.075);
  box(root, [4.58, 0.11, 2.17], ivory, 0, 1.275, -0.48, 0.05);
  box(root, [4.08, 1.47, 0.16], coat("#986745"), 0, 1.85, -1.38, 0.08);
  for (const x of [-2.04, 2.04]) {
    box(root, [0.25, 1.54, 1.82], shell, x, 1.9, -0.45, 0.07);
    box(root, [0.11, 1.51, 0.15], brass, x, 1.94, 0.51, 0.045);
    box(root, [0.58, 0.36, 0.055], ivory, x * 0.72, 1.94, 0.52, 0.085);
    for (const dy of [-0.095, 0, 0.095])
      box(root, [0.34, 0.022, 0.018], brassDark, x * 0.72, 1.94 + dy, 0.549, 0.008);
  }
  for (let i = 0; i < 11; i++) {
    const x = (i - 5) * 0.36;
    box(root, [0.026, 0.56, 0.027], brassDark, x, 0.849, 0.49, 0.009);
    part(root, new SphereGeometry(0.031, 10, 8), mint, x, 0.6, 0.515);
    box(root, [0.33, 0.25, 0.97], i % 2 ? ivory : shell, x, 2.49, 0.57, 0.065).rotation.x = 0.16;
  }
  box(root, [4.49, 0.25, 2.08], shell, 0, 2.67, -0.38, 0.12);
  box(root, [4.14, 0.09, 1.8], brass, 0, 2.814, -0.38, 0.04);
  box(root, [3.0, 0.76, 0.2], brass, 0, 2.96, 0.544, 0.1);
  const texture = signTexture();
  part(
    root,
    new PlaneGeometry(2.85, 0.67),
    new MeshBasicMaterial({ map: texture, toneMapped: false }),
    0,
    2.96,
    0.65,
  );
  box(root, [3.8, 0.046, 0.042], light, 0, 2.353, 0.3, 0.014);
  box(root, [3.9, 0.03, 0.04], mint, 0, 0.58, 0.53, 0.012);
  box(root, [3.7, 0.055, 0.115], dark, 0, 1.09, 0.502, 0.018);
  espresso(root, brass, ivory, dark);
  const fans = [
    fan(root, -2.33, 0.05, shell, brass, dark, mint),
    fan(root, 2.33, 0.05, shell, brass, dark, mint),
    fan(root, -2.31, -1.15, shell, brass, dark, light),
    fan(root, 2.31, -1.15, shell, brass, dark, light),
  ];
  const chimney = part(root, new CylinderGeometry(0.105, 0.114, 0.39, 23), brass, 1.59, 2.96, -0.5);
  chimney.rotation.z = -0.1;
  part(root, new CylinderGeometry(0.157, 0.14, 0.084, 28), dark, 1.61, 3.18, -0.5);
  return {
    root,
    texture,
    spin(t: number) {
      fans.forEach((fan, i) => {
        fan.rotation.y = t * 22 * (i % 2 ? -1 : 1) + i;
      });
    },
  };
}

export function buildCup() {
  const root = new Group();
  const material = cream(),
    sea = teal(),
    brass = gold(),
    coffee = new MeshStandardMaterial({ color: "#4c2515", roughness: 0.24 }),
    crema = new MeshStandardMaterial({ color: "#b17340", roughness: 0.54 });
  part(
    root,
    new LatheGeometry(
      [
        [0.083, 0],
        [0.106, 0.008],
        [0.133, 0.26],
        [0.138, 0.283],
        [0.126, 0.291],
        [0.116, 0.269],
        [0.09, 0.024],
        [0.083, 0],
      ].map(([r, y]) => new Vector2(r, y)),
      36,
    ),
    material,
    0,
    0,
    0,
  );
  part(root, new CylinderGeometry(0.1268, 0.1161, 0.1, 36, 1, true), sea, 0, 0.126, 0);
  part(root, new TorusGeometry(0.122, 0.026, 10, 42), brass, 0, 0.278, 0).rotation.x = Math.PI / 2;
  part(root, new CylinderGeometry(0.12, 0.116, 0.01, 33, 1), coffee, 0, 0.267, 0);
  const cremaArc = part(
    root,
    new TorusGeometry(0.101, 0.008, 8, 34, Math.PI * 1.29),
    crema,
    0,
    0.273,
    0,
  );
  cremaArc.rotation.set(Math.PI * 0.5, 0, -0.57);
  cremaArc.scale.y = 0.86;
  part(root, new SphereGeometry(0.017, 12, 9), crema, 0.057, 0.273, -0.04).scale.set(1, 0.15, 0.57);
  part(
    root,
    new TorusGeometry(0.069, 0.018, 11, 24, Math.PI * 1.35),
    material,
    0.132,
    0.174,
    0,
  ).rotation.z = -2.17;
  return root;
}

export function foamParts(root: Group) {
  const g = new SphereGeometry(1, 12, 8);
  const material = new MeshStandardMaterial({
    color: "#794520",
    roughness: 0.34,
    side: DoubleSide,
  });
  const crema = new MeshStandardMaterial({ color: "#b9824d", roughness: 0.48, side: DoubleSide });
  return Array.from({ length: 24 }, (_, i) =>
    part(root, g, i % 6 === 0 ? crema : material, 0, 0, 0),
  );
}
