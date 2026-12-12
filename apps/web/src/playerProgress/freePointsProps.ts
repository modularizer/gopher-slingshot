/** Original dimensional prize cabinet, brass crank and weighted road cones. */
import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
  type BufferGeometry,
  type Material,
} from "three";

function put<T extends Material>(
  root: Group,
  geometry: BufferGeometry,
  paint: T,
  x: number,
  y: number,
  z: number,
): Mesh<BufferGeometry, T> {
  const part = new Mesh(geometry, paint);
  part.position.set(x, y, z);
  root.add(part);
  return part;
}
function enamel(color: number, metalness = 0) {
  return new MeshStandardMaterial({ color, roughness: 0.5, metalness });
}

function displaySign() {
  const canvas = document.createElement("canvas");
  canvas.width = 384;
  canvas.height = 220;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Points sign needs a drawing context");
  ctx.fillStyle = "#172d27";
  ctx.fillRect(0, 0, 384, 220);
  ctx.strokeStyle = "#b58e4f";
  ctx.lineWidth = 10;
  ctx.strokeRect(7, 7, 370, 206);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd48b";
  ctx.font = "800 49px system-ui,sans-serif";
  ctx.fillText("POINTS", 192, 90);
  ctx.font = "800 69px system-ui,sans-serif";
  ctx.fillStyle = "#cff794";
  ctx.fillText("0¢", 192, 171);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return new MeshBasicMaterial({ map: texture, toneMapped: false });
}

function cabinet(root: Group) {
  const face = enamel(0x315b43, 0.13);
  const side = enamel(0x233f33, 0.07);
  const amber = enamel(0xd99e55, 0.3);
  const foot = enamel(0x4c3629);
  const shine = enamel(0xf9d794, 0.36);
  const door = enamel(0x101f1a);
  put(root, new BoxGeometry(0.84, 1.36, 0.64), side, 0, 0.76, 0);
  put(root, new BoxGeometry(0.91, 0.08, 0.72), amber, 0, 1.42, 0);
  put(root, new BoxGeometry(0.91, 0.1, 0.72), foot, 0, 0.1, 0);
  put(root, new BoxGeometry(0.76, 1.18, 0.045), amber, 0, 0.76, 0.329);
  put(root, new BoxGeometry(0.69, 1.13, 0.046), face, 0, 0.76, 0.357);
  put(root, new BoxGeometry(0.54, 0.34, 0.018), shine, 0, 1.12, 0.389);
  put(root, new PlaneGeometry(0.51, 0.306), displaySign(), 0, 1.12, 0.402);
  put(root, new BoxGeometry(0.56, 0.28, 0.04), amber, 0, 0.42, 0.406);
  put(root, new BoxGeometry(0.48, 0.212, 0.05), door, 0, 0.42, 0.425);
  put(root, new BoxGeometry(0.57, 0.061, 0.22), amber, 0, 0.282, 0.479);
  for (const x of [-0.36, 0.36]) {
    put(root, new BoxGeometry(0.037, 1.22, 0.041), shine, x, 0.76, 0.392);
    put(root, new BoxGeometry(0.11, 0.1, 0.45), foot, x * 0.83, 0.05, 0.075);
  }
  // Slats, switch plate, and pill-shaped throw lever on the gopher's side.
  for (const y of [0.32, 0.37, 0.42, 0.47, 0.52]) {
    put(root, new BoxGeometry(0.022, 0.021, 0.2), door, 0.427, y, 0.017);
  }
  put(root, new CylinderGeometry(0.059, 0.059, 0.035, 20), shine, 0.232, 0.78, 0.39).rotation.x =
    Math.PI / 2;
  const lamp = new MeshStandardMaterial({
    color: 0x9ed346,
    emissive: 0x81e648,
    emissiveIntensity: 0.36,
  });
  put(root, new SphereGeometry(0.043, 16, 12), lamp, 0.232, 0.78, 0.42);
  const crank = new Group();
  crank.position.set(-0.34, 0.74, 0.436);
  root.add(crank);
  const pin = put(crank, new CylinderGeometry(0.066, 0.066, 0.066, 20), amber, 0, 0, 0.012);
  pin.rotation.x = Math.PI / 2;
  const rod = put(crank, new BoxGeometry(0.13, 0.029, 0.035), shine, -0.065, 0, 0.047);
  rod.rotation.z = -0.13;
  const handle = put(
    crank,
    new SphereGeometry(0.058, 18, 12),
    enamel(0xe48652),
    -0.134,
    0.01,
    0.076,
  );
  handle.scale.set(0.84, 0.83, 1.4);
  return { crank, handle, lamp };
}

function cone() {
  const root = new Group();
  const burnt = enamel(0x593a2e);
  const orange = enamel(0xfb884a);
  const reflective = enamel(0xfff2cb, 0.06);
  const profile = [
    new Vector2(0.137, 0.045),
    new Vector2(0.119, 0.07),
    new Vector2(0.033, 0.355),
    new Vector2(0.014, 0.383),
    new Vector2(0, 0.383),
  ];
  put(root, new BoxGeometry(0.3, 0.045, 0.28), burnt, 0, 0.021, 0);
  put(
    root,
    new CylinderGeometry(0.149, 0.158, 0.033, 4, 1, false, Math.PI / 4),
    orange,
    0,
    0.049,
    0,
  );
  put(root, new LatheGeometry(profile, 22), orange, 0, 0, 0);
  put(root, new CylinderGeometry(0.076, 0.095, 0.073, 22, 1, true), reflective, 0, 0.179, 0);
  return root;
}

export function freePointsProps() {
  const root = new Group();
  const machine = new Group();
  machine.position.x = -0.55;
  root.add(machine);
  const items = [cone(), cone(), cone()];
  root.add(...items);
  return { root, machine, items, ...cabinet(machine) };
}
