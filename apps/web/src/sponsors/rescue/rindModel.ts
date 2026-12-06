/** Watermelon-print swim tube: separate inflatable seams, heat-stamped seeds, and pull valve. */
import {
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
} from "three";

const tube = 0.219;
const radius = 0.53;
const around = 96;
const profile = 44;
const up = new Vector3(0, 1, 0);

function surface(color: number, roughness = 0.47) {
  return new MeshStandardMaterial({ color, roughness, side: DoubleSide });
}

function vinylPoint(theta: number, phi: number, out: Vector3): Vector3 {
  const segment = Math.cos(12 * theta + Math.sin(4 * theta)) * 0.0035;
  const cross = tube + segment;
  const r = radius + cross * Math.cos(phi);
  return out.set(Math.cos(theta) * r, cross * 0.79 * Math.sin(phi), Math.sin(theta) * r);
}

const pale = new Color(0xffeaa1);
const fruit = new Color(0xec4658);
const coral = new Color(0xff776a);
const green = new Color(0x83b03a);
const forest = new Color(0x236b31);
const white = new Color(0xffedbb);

function vinylTint(theta: number, phi: number, color: Color): Color {
  const height = Math.sin(phi);
  const outer = Math.cos(phi);
  if (height > 0.5) {
    const freckle = 0.1 * Math.cos(theta * 17 + phi * 21) * Math.sin(phi * 40 - theta * 10);
    const smooth = 1 - Math.min(1, Math.max(0, (outer - 0.16) * 2.1));
    if (outer > 0.56) return color.copy(pale).lerp(white, 0.58);
    return color.copy(fruit).lerp(coral, Math.min(1, smooth * 0.75 + 0.13 + freckle));
  }
  const stripe = Math.sin(
    theta * 14 + 0.72 * Math.sin(phi * 4.2 + theta * 5) + 0.36 * Math.sin(phi * 8.9 - theta * 3),
  );
  return color.copy(green).lerp(forest, Math.max(0.09, (stripe + 0.3) * 0.7));
}

function skin(): Mesh {
  const positions = [];
  const normals = [];
  const values = [];
  const indices = [];
  const point = new Vector3();
  const tint = new Color();
  for (let j = 0; j <= around; j++) {
    const theta = (j / around) * 2 * Math.PI;
    for (let i = 0; i <= profile; i++) {
      const phi = (i / profile) * 2 * Math.PI;
      positions.push(...vinylPoint(theta, phi, point).toArray());
      normals.push(
        ...point
          .set(
            Math.cos(theta) * Math.cos(phi),
            Math.sin(phi) / 0.79,
            Math.sin(theta) * Math.cos(phi),
          )
          .normalize()
          .toArray(),
      );
      values.push(...vinylTint(theta, phi, tint).toArray());
      if (j >= around || i >= profile) continue;
      const a = j * (profile + 1) + i;
      const b = a + profile + 1;
      indices.push(a, a + 1, b + 1, a, b + 1, b);
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute("position", new Float32BufferAttribute(positions, 3));
  shape.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  shape.setAttribute("color", new Float32BufferAttribute(values, 3));
  shape.setIndex(indices);
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.36,
    side: DoubleSide,
  });
  return new Mesh(shape, material);
}

function seeds(): Group {
  const layer = new Group();
  const seedSize = new SphereGeometry(1, 8, 5);
  const body = surface(0x391731, 0.5);
  const shine = surface(0xce625b, 0.73);
  const axis = new Vector3();
  const position = new Vector3();
  const facing = new Quaternion();
  for (let i = 0; i < 39; i++) {
    const theta = i * ((2 * Math.PI) / 39);
    const phi = 1.13 + 0.54 * Math.sin(i * 0.896) ** 2 + ((i % 3) / 3) * 0.39;
    const size = 0.02 + 0.005 * Math.sin(i * 4);
    const seed = new Mesh(seedSize, body);
    const gloss = new Mesh(seedSize, shine);
    const tilt = -0.19 + Math.sin(i * 12.31) * 0.51;
    vinylPoint(theta, phi, position);
    axis.set(Math.cos(theta) * Math.cos(phi), Math.sin(phi), Math.sin(theta) * Math.cos(phi));
    facing.setFromUnitVectors(up, axis);
    seed.position.copy(position).addScaledVector(axis, 0.003);
    seed.quaternion.copy(facing);
    seed.rotateY(theta + tilt);
    seed.scale.set(size * 0.48, 0.004, size * 1.35);
    gloss.position.copy(seed.position).addScaledVector(axis, 0.0042);
    gloss.quaternion.copy(seed.quaternion);
    gloss.scale.set(size * 0.045, 0.0017, size * 0.56);
    layer.add(seed, gloss);
  }
  return layer;
}

function productDecal() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 188;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.beginPath();
    ctx.roundRect(5, 8, 502, 172, 83);
    ctx.fillStyle = "#102e2a";
    ctx.fill();
    ctx.strokeStyle = "#aedd70";
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.fillStyle = "#faf8ba";
    ctx.font = "900 68px sans-serif";
    ctx.fillText("RIND RIDE", 256, 91);
    ctx.strokeStyle = "#ff766f";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(87, 103);
    ctx.lineTo(425, 103);
    ctx.stroke();
    ctx.font = "700 27px sans-serif";
    ctx.fillStyle = "#ffb0a2";
    ctx.fillText("INFLATE THE GOOD TIMES", 256, 141);
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const uv = [];
  const positions = [];
  const indices = [];
  const normal = new Vector3();
  const point = new Vector3();
  const columns = 28,
    rows = 12;
  for (let j = 0; j <= columns; j++)
    for (let i = 0; i <= rows; i++) {
      const u = j / columns,
        v = i / rows;
      const theta = Math.PI / 2 - (u - 0.5) * 0.87;
      const phi = 0.1 + 0.93 * v;
      vinylPoint(theta, phi, point);
      normal
        .set(Math.cos(theta) * Math.cos(phi), Math.sin(phi) / 0.79, Math.sin(theta) * Math.cos(phi))
        .normalize();
      positions.push(...point.addScaledVector(normal, 0.007).toArray());
      uv.push(u, v);
      if (j === columns || i === rows) continue;
      const a = j * (rows + 1) + i,
        b = a + rows + 1;
      indices.push(a, a + 1, b + 1, a, b + 1, b);
    }
  const badge = new BufferGeometry();
  badge.setAttribute("position", new Float32BufferAttribute(positions, 3));
  badge.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  badge.setIndex(indices);
  badge.computeVertexNormals();
  return new Mesh(
    badge,
    new MeshStandardMaterial({
      map,
      transparent: true,
      alphaTest: 0.22,
      side: DoubleSide,
      roughness: 0.45,
    }),
  );
}

function valve() {
  const group = new Group();
  const stem = new Mesh(new CylinderGeometry(0.035, 0.049, 0.057, 14), surface(0xf6ffdf));
  stem.position.y = 0.016;
  const cap = new Mesh(new CylinderGeometry(0.035, 0.035, 0.018, 13), surface(0xffd75c));
  cap.position.y = 0.048;
  const collar = new Mesh(new TorusGeometry(0.044, 0.012, 6, 18), surface(0x799e45));
  collar.rotation.x = -Math.PI / 2;
  group.add(stem, cap, collar);
  group.position.set(-0.175, 0.155, 0.487);
  group.rotation.z = 0.33;
  return { group, cap };
}

export function makeRindTube() {
  const root = new Group();
  root.name = "Rind Ride watermelon-print inflatable, seam welded vinyl and cap";
  root.add(skin(), seeds(), productDecal());
  const glue = surface(0x3a8638);
  const seam = new Mesh(new TorusGeometry(radius + tube - 0.006, 0.009, 7, around), glue);
  seam.rotation.x = -Math.PI / 2;
  root.add(seam);
  const innerSeam = new Mesh(
    new TorusGeometry(radius - tube + 0.006, 0.006, 5, around),
    surface(0xf8bc8b),
  );
  innerSeam.rotation.x = -Math.PI / 2;
  root.add(innerSeam);
  const pull = valve();
  root.add(pull.group);
  return { root, valve: pull.group, cap: pull.cap };
}
