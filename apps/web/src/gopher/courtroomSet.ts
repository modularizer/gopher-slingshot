/** Walnut, leather and brass courtroom built for a tiny judge and one cookie of evidence. */
import {
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  type BufferGeometry,
} from "three";

function material(color: number, metalness = 0) {
  return new MeshStandardMaterial({ color, metalness, roughness: 0.54 });
}
function piece(
  root: Group,
  geometry: BufferGeometry,
  coat: MeshStandardMaterial,
  x: number,
  y: number,
  z: number,
) {
  const mesh = new Mesh(geometry, coat);
  mesh.position.set(x, y, z);
  root.add(mesh);
  return mesh;
}
function box(
  root: Group,
  paint: MeshStandardMaterial,
  x: number,
  y: number,
  z: number,
  a: number,
  b: number,
  c: number,
) {
  return piece(root, new BoxGeometry(a, b, c), paint, x, y, z);
}

function walnut() {
  const surface = document.createElement("canvas");
  surface.width = 128;
  surface.height = 64;
  const ctx = surface.getContext("2d");
  if (!ctx) throw new Error("Court bench needs wood grain");
  ctx.fillStyle = "#573522";
  ctx.fillRect(0, 0, 128, 64);
  for (let row = 0; row < 70; row += 2) {
    ctx.lineWidth = row % 4 === 0 ? 0.5 : 0.85;
    ctx.strokeStyle = row % 6 === 0 ? "#3e2518" : "#774729";
    ctx.beginPath();
    ctx.moveTo(0, row);
    for (let x = 0; x <= 128; x += 4) {
      ctx.lineTo(x, row + 1.6 * Math.sin(x * 0.085 + row * 0.4) + Math.sin(x * 0.027 - row * 0.9));
    }
    ctx.stroke();
  }
  const texture = new CanvasTexture(surface);
  texture.colorSpace = SRGBColorSpace;
  return new MeshStandardMaterial({ map: texture, color: 0xffffff, roughness: 0.52 });
}

function podium(root: Group) {
  const wood = walnut();
  const trim = material(0x98582d);
  const recess = material(0x6e401f);
  const gold = material(0xcaa25a, 0.48);
  box(root, wood, 0, 0.45, 0.63, 2.61, 0.79, 0.86);
  box(root, trim, 0, 0.85, 0.64, 2.77, 0.079, 0.92);
  box(root, wood, 0, 0.92, 0.64, 2.88, 0.08, 1);
  box(root, recess, 0, 0.12, 0.68, 2.74, 0.12, 0.92);
  for (const x of [-0.91, 0, 0.91]) {
    box(root, trim, x, 0.48, 1.067, 0.79, 0.52, 0.043);
    box(root, recess, x, 0.48, 1.095, 0.7, 0.44, 0.039);
    box(root, wood, x, 0.48, 1.118, 0.62, 0.36, 0.027);
  }
  const plaque = document.createElement("canvas");
  plaque.width = 480;
  plaque.height = 144;
  const ctx = plaque.getContext("2d");
  if (!ctx) throw new Error("Court bench needs insignia");
  ctx.fillStyle = "#be9351";
  ctx.fillRect(0, 0, plaque.width, plaque.height);
  ctx.strokeStyle = "#e2bf7a";
  ctx.lineWidth = 7;
  ctx.strokeRect(7, 7, 466, 130);
  ctx.fillStyle = "#482c21";
  ctx.textAlign = "center";
  ctx.font = "bold 51px Georgia";
  ctx.fillText("BURROW COURT", 240, 93, 425);
  const map = new CanvasTexture(plaque);
  map.colorSpace = SRGBColorSpace;
  const lettering = new MeshStandardMaterial({ map, roughness: 0.7 });
  box(root, gold, 0, 0.49, 1.144, 0.57, 0.177, 0.022);
  box(root, lettering, 0, 0.49, 1.158, 0.553, 0.158, 0.012);
}

function courtBackground(root: Group) {
  const wall = material(0x241d20);
  const panel = material(0x29503f);
  const rim = material(0x805936);
  const trim = material(0x4e3021);
  const brass = material(0xe5b765, 0.59);
  const dark = material(0x6c3740);
  const leather = material(0x844247);
  box(root, wall, 0, 1.22, -1.25, 7, 3, 0.18);
  box(root, trim, 0, 0.12, -0.4, 7, 0.26, 4);
  box(root, panel, 0, 1.73, -1.12, 1.83, 1.17, 0.09);
  for (const x of [-2.16, -1.14, 1.14, 2.16]) {
    box(root, trim, x, 1.22, -0.95, 0.27, 2.46, 0.28);
    box(root, rim, x, 2.3, -0.79, 0.4, 0.125, 0.28);
    box(root, rim, x, 0.29, -0.79, 0.4, 0.135, 0.27);
    for (const f of [-0.077, 0, 0.077]) box(root, rim, x + f, 1.27, -0.785, 0.018, 1.84, 0.022);
  }
  box(root, trim, 0, 1.15, -0.96, 7, 0.085, 0.22);
  const chair = piece(root, new SphereGeometry(0.64, 20, 16), dark, 0, 1.25, -0.71);
  chair.scale.set(0.91, 1.18, 0.22);
  const seat = piece(root, new SphereGeometry(0.61, 20, 16), leather, 0, 1.3, -0.62);
  seat.scale.set(0.82, 1.05, 0.176);
  for (const x of [-0.37, 0.37]) {
    for (const y of [1.2, 1.4, 1.59]) {
      piece(root, new SphereGeometry(0.02, 9, 6), brass, x, y, -0.52);
    }
  }
  const seal = piece(root, new CylinderGeometry(0.221, 0.238, 0.045, 30), rim, 0, 2.025, -1.046);
  seal.rotation.x = Math.PI / 2;
  piece(root, new TorusGeometry(0.194, 0.012, 8, 32), brass, 0, 2.025, -1.014);
  const acorn = piece(root, new SphereGeometry(0.082, 18, 12), brass, 0, 1.999, -1.013);
  acorn.scale.set(0.86, 1.18, 0.35);
  const cap = piece(
    root,
    new SphereGeometry(0.089, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.68),
    brass,
    0,
    2.049,
    -0.987,
  );
  cap.scale.set(1.1, 0.47, 0.39);
  box(root, brass, 0.01, 2.098, -0.993, 0.023, 0.055, 0.022).rotation.z = -0.35;
}

function awardCookie(root: Group) {
  const cookie = new Group();
  root.add(cookie);
  const biscuit = material(0xd68839);
  const toasted = material(0xab5629);
  const chip = material(0x492a20);
  piece(cookie, new CylinderGeometry(0.156, 0.172, 0.047, 20), toasted, 0, 0, 0);
  const mound = piece(cookie, new SphereGeometry(0.167, 22, 12), biscuit, 0, 0.012, 0);
  mound.scale.y = 0.22;
  for (const [x, z, size] of [
    [-0.075, 0.04, 0.022],
    [0.077, 0.086, 0.024],
    [0.065, -0.059, 0.029],
    [-0.031, -0.074, 0.026],
    [0.015, 0.022, 0.023],
  ] as const) {
    const dot = piece(cookie, new SphereGeometry(size, 7, 5), chip, x, 0.045, z);
    dot.scale.y = 0.44;
  }
  return cookie;
}

function courtroomGavel(root: Group) {
  const gavel = new Group();
  root.add(gavel);
  const wood = material(0x85502a);
  const dark = material(0x472c20);
  const brass = material(0xe5bb72, 0.42);
  const hammer = piece(gavel, new CylinderGeometry(0.081, 0.081, 0.236, 18), wood, 0, 0, 0);
  hammer.rotation.z = Math.PI / 2;
  piece(gavel, new CylinderGeometry(0.035, 0.031, 0.39, 14), wood, 0, 0.155, -0.023).rotation.x =
    -0.16;
  piece(gavel, new CylinderGeometry(0.038, 0.038, 0.045, 14), brass, 0, 0.293, -0.047).rotation.x =
    -0.16;
  for (const x of [-0.112, 0.112]) {
    piece(gavel, new CylinderGeometry(0.083, 0.083, 0.045, 18), brass, x, 0, 0).rotation.z =
      Math.PI / 2;
  }
  piece(root, new CylinderGeometry(0.167, 0.178, 0.036, 24), dark, 0.78, 0.979, 0.81);
  piece(root, new CylinderGeometry(0.14, 0.152, 0.02, 24), wood, 0.78, 1.002, 0.81);
  return gavel;
}

function docketPaper() {
  const page = document.createElement("canvas");
  page.width = 320;
  page.height = 400;
  const ctx = page.getContext("2d");
  if (!ctx) throw new Error("Court docket needs a drawing context");
  ctx.fillStyle = "#f3dfb1";
  ctx.fillRect(0, 0, 320, 400);
  ctx.strokeStyle = "#aa845e";
  ctx.lineWidth = 6;
  ctx.strokeRect(16, 16, 288, 368);
  ctx.fillStyle = "#57382f";
  ctx.textAlign = "center";
  ctx.font = "700 36px Georgia";
  ctx.fillText("APPEAL", 160, 80);
  ctx.fillText("FORM 1-B", 160, 120);
  ctx.strokeStyle = "#7a644a";
  ctx.lineWidth = 5;
  for (let i = 0; i < 5; i += 1) {
    ctx.beginPath();
    ctx.moveTo(48, 174 + i * 27);
    ctx.lineTo(i === 4 ? 187 : 270, 174 + i * 27);
    ctx.stroke();
  }
  ctx.strokeStyle = "#99482d";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(226, 315, 32, 0, 2 * Math.PI);
  ctx.stroke();
  const map = new CanvasTexture(page);
  map.colorSpace = SRGBColorSpace;
  return new MeshStandardMaterial({ map, roughness: 0.95 });
}

function paperwork(root: Group) {
  const paper = material(0xe8ce9e);
  const folder = material(0xac6341);
  const stampInk = material(0x8f4537);
  const wood = material(0x62422d);
  const docket = new Group();
  const stamp = new Group();
  root.add(docket, stamp);
  const stack = new Group();
  root.add(stack);
  box(stack, folder, 0.08, 0.981, 0.64, 0.59, 0.028, 0.47).rotation.y = -0.073;
  for (let i = 0; i < 4; i += 1)
    box(stack, paper, 0.08 + i * 0.008, 0.999 + i * 0.008, 0.62, 0.53, 0.008, 0.418).rotation.y =
      i * 0.04 - 0.077;
  box(docket, folder, 0, 0, 0, 0.54, 0.445, 0.027);
  box(docket, docketPaper(), 0, 0, 0.017, 0.486, 0.389, 0.011);
  box(stamp, stampInk, 0, 0.022, 0, 0.119, 0.045, 0.091);
  box(stamp, wood, 0, 0.075, 0, 0.072, 0.068, 0.061);
  piece(stamp, new SphereGeometry(0.042, 12, 8), wood, 0, 0.109, 0);
  return { docket, stamp };
}

/** Small timber riser keeps the claimant's feet in frame beside the judge's bench. */
export function witnessStep(root: Group): void {
  const wood = material(0x704629);
  const rim = material(0xc29356);
  box(root, wood, 1.13, 0.335, 1.24, 0.58, 0.17, 0.5).rotation.y = -0.49;
  box(root, rim, 1.13, 0.43, 1.24, 0.65, 0.045, 0.55).rotation.y = -0.49;
}

/** Build the stage without fetching any additional art. */
export function courtroomSet() {
  const root = new Group();
  courtBackground(root);
  podium(root);
  const cookie = awardCookie(root);
  const gavel = courtroomGavel(root);
  const dish = new Group();
  root.add(dish);
  const center = piece(dish, new CircleGeometry(0.184, 28), material(0x805139), 0, 0.022, 0);
  center.rotation.x = -Math.PI / 2;
  const lip = piece(
    dish,
    new TorusGeometry(0.195, 0.019, 8, 32),
    material(0xb89265, 0.32),
    0,
    0.031,
    0,
  );
  lip.rotation.x = -Math.PI / 2;
  return { root, cookie, gavel, dish, ...paperwork(root) };
}

function collarTab(root: Group, x: number, spin: number) {
  const shape = new Shape()
    .moveTo(0, 0)
    .lineTo(0.15, 0.014)
    .lineTo(0.1, -0.215)
    .lineTo(0.014, -0.215)
    .closePath();
  const tab = piece(
    root,
    new ExtrudeGeometry(shape, { depth: 0.014, bevelEnabled: false }),
    material(0xf0e4bf),
    x,
    0.61,
    0.286,
  );
  tab.rotation.z = spin;
}

/** Put recognizable judicial black and ivory over the shared production character. */
export function courtroomRobe() {
  const root = new Group();
  const nylon = material(0x222638);
  const satin = material(0x414252);
  const silhouette = [
    new Vector2(0.02, 0.09),
    new Vector2(0.314, 0.09),
    new Vector2(0.329, 0.25),
    new Vector2(0.316, 0.42),
    new Vector2(0.269, 0.53),
    new Vector2(0.25, 0.59),
    new Vector2(0.188, 0.639),
  ];
  const shirt = piece(root, new LatheGeometry(silhouette, 34), nylon, 0, 0, -0.012);
  shirt.scale.z = 0.88;
  for (const side of [-1, 1]) {
    const lapel = box(root, satin, side * 0.166, 0.482, 0.271, 0.067, 0.275, 0.024);
    lapel.rotation.z = -side * 0.36;
    collarTab(root, side > 0 ? 0.026 : -0.132, side * 0.08);
  }
  return root;
}

/** Thin half-rim spectacles retain the judge’s actual eye expressions. */
export function courtroomSpecs() {
  const root = new Group();
  const brass = material(0xe4b76e, 0.48);
  for (const side of [-1, 1]) {
    const eye = piece(root, new TorusGeometry(0.074, 0.011, 8, 24), brass, side * 0.091, 0, 0);
    eye.scale.set(1.05, 0.88, 1);
    const hinge = box(root, brass, side * 0.17, 0.018, -0.041, 0.021, 0.018, 0.1);
    hinge.rotation.y = side * 0.2;
  }
  box(root, brass, 0, 0.018, 0.007, 0.048, 0.016, 0.02);
  return root;
}
