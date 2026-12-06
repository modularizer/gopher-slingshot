/** Moon Loam high-top: lofted leather and rubber, stitched panels, brass eyes and woven laces. */
import {
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from "three";

type Knot = readonly [z: number, half: number, bottom: number, crown: number];
type Point = readonly [number, number, number];

const outsole: readonly Knot[] = [
  [-0.132, 0.001, 0.019, 0.023],
  [-0.122, 0.063, 0.008, 0.045],
  [-0.093, 0.087, 0.003, 0.047],
  [-0.04, 0.087, 0.002, 0.046],
  [0.035, 0.078, 0.002, 0.045],
  [0.13, 0.1, 0.002, 0.044],
  [0.213, 0.112, 0.003, 0.044],
  [0.274, 0.106, 0.005, 0.049],
  [0.315, 0.081, 0.013, 0.054],
  [0.334, 0.034, 0.024, 0.052],
  [0.338, 0.001, 0.036, 0.037],
];
const upper: readonly Knot[] = [
  [-0.121, 0.002, 0.055, 0.12],
  [-0.111, 0.054, 0.04, 0.19],
  [-0.09, 0.074, 0.039, 0.232],
  [-0.045, 0.079, 0.039, 0.256],
  [0.013, 0.08, 0.039, 0.254],
  [0.068, 0.082, 0.039, 0.218],
  [0.123, 0.088, 0.04, 0.154],
  [0.185, 0.101, 0.041, 0.112],
  [0.242, 0.103, 0.042, 0.101],
  [0.287, 0.09, 0.044, 0.091],
  [0.316, 0.062, 0.049, 0.083],
  [0.331, 0.001, 0.058, 0.06],
];
const soleBand = outsole.map(([z, half, bottom, crown]): Knot => [
  z * 0.988,
  half * 1.005,
  bottom + 0.013,
  crown + 0.016,
]);

function curve(knots: readonly Knot[], channel: 1 | 2 | 3): CatmullRomCurve3 {
  return new CatmullRomCurve3(
    knots.map((k) => new Vector3(k[0], k[channel], 0)),
    false,
    "centripetal",
  );
}

function ringPoint(
  radii: readonly [CatmullRomCurve3, CatmullRomCurve3, CatmullRomCurve3],
  t: number,
  angle: number,
  squareness: number,
): Vector3 {
  const half = radii[0].getPoint(t);
  const bottom = radii[1].getPoint(t).y;
  const top = radii[2].getPoint(t).y;
  const x = Math.cos(angle);
  const y = Math.sin(angle);
  const b = Math.max(0.0001, half.y);
  const r = Math.pow(Math.abs(y), squareness);
  return new Vector3(
    Math.sign(x) * Math.pow(Math.abs(x), squareness) * b,
    (top + bottom + (top - bottom) * r * Math.sign(y)) / 2,
    half.x,
  );
}

function radii(knots: readonly Knot[]) {
  return [curve(knots, 1), curve(knots, 2), curve(knots, 3)] as const;
}

function loft(
  knots: readonly Knot[],
  squash: number,
  start = 0,
  end = 1,
  fromAngle = 0,
  toAngle = Math.PI * 2,
  offset = 0,
): BufferGeometry {
  const rs = radii(knots);
  const coords: number[] = [];
  const index: number[] = [];
  const length = 36;
  const width = 40;
  for (let l = 0; l <= length; l++) {
    const t = start + ((end - start) * l) / length;
    for (let i = 0; i <= width; i++) {
      const angle = fromAngle + ((toAngle - fromAngle) * i) / width;
      const v = ringPoint(rs, t, angle, squash);
      coords.push(v.x + Math.cos(angle) * offset, v.y + Math.sin(angle) * offset, v.z);
      if (!l || !i) continue;
      const end = l * (width + 1) + i;
      const prev = end - width - 1;
      index.push(prev - 1, prev, end, prev - 1, end, end - 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(coords, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function paint(color: number, roughness: number, metalness = 0): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness, metalness });
}

function wire(
  parent: Group,
  path: readonly Point[],
  radius: number,
  material: MeshStandardMaterial,
): void {
  const curve = new CatmullRomCurve3(path.map((p) => new Vector3(...p)));
  parent.add(new Mesh(new TubeGeometry(curve, Math.max(8, path.length * 3), radius, 6), material));
}

function logo(tongue: boolean): CanvasTexture {
  const board = document.createElement("canvas");
  board.width = 320;
  board.height = tongue ? 252 : 132;
  const ink = board.getContext("2d");
  if (!ink) throw new Error("Sneaker marks require Canvas 2D");
  ink.beginPath();
  ink.roundRect(4, 4, board.width - 8, board.height - 8, 21);
  ink.fillStyle = tongue ? "#d8bc76" : "#151733";
  ink.fill();
  ink.strokeStyle = tongue ? "#5e442d" : "#e9c67c";
  ink.lineWidth = 5;
  ink.stroke();
  ink.fillStyle = tongue ? "#171f46" : "#f8daa2";
  ink.textAlign = "center";
  if (tongue) {
    ink.beginPath();
    ink.arc(160, 78, 44, 0.12, 5.66);
    ink.arc(179, 65, 37, 5.15, 1.7, true);
    ink.fill();
    ink.font = "900 43px sans-serif";
    ink.fillText("MOON LOAM", 160, 161);
    ink.font = "bold 20px sans-serif";
    ink.fillText("A N T I  /  G R I P", 160, 209);
  } else {
    ink.font = "italic 900 49px sans-serif";
    ink.fillText("MOON LOAM", 158, 60);
    ink.font = "bold 23px monospace";
    ink.fillText("N O .   0 1", 160, 101);
  }
  const map = new CanvasTexture(board);
  map.colorSpace = SRGBColorSpace;
  return map;
}

function patch(
  shoe: Group,
  width: number,
  height: number,
  position: Point,
  rotation: Point,
  tongue: boolean,
): void {
  const panel = new Mesh(
    new PlaneGeometry(width, height),
    new MeshStandardMaterial({ map: logo(tongue), transparent: true, roughness: 0.73 }),
  );
  panel.position.set(...position);
  panel.rotation.set(...rotation);
  shoe.add(panel);
}

function decorate(shoe: Group, side: number): void {
  const eyelets = paint(0xddb156, 0.32, 0.62);
  const lace = paint(0xf7b46a, 0.71);
  const binding = paint(0x375695, 0.67);
  const rings = radii(upper);
  for (const z of [-1, 1]) {
    const path = Array.from({ length: 27 }, (_, i): Point => {
      const t = 0.14 + (i / 26) * 0.65;
      const phase = Math.sin((i / 26) * Math.PI) * 0.32;
      const a = z < 0 ? Math.PI - 0.24 - phase : 0.24 + phase;
      const point = ringPoint(rings, t, a, 0.72);
      return [point.x + z * 0.004, point.y + 0.003, point.z];
    });
    wire(shoe, path, 0.0035, binding);
  }
  for (let i = 0; i < 5; i++) {
    const z = 0.084 + 0.027 * i;
    const y = [0.211, 0.179, 0.154, 0.134, 0.12][i] ?? 0.12;
    const y2 = [0.179, 0.154, 0.134, 0.12, 0.116][i] ?? 0.12;
    for (const x of [-1, 1]) {
      const eye = new Mesh(new TorusGeometry(0.008, 0.0022, 6, 13), eyelets);
      eye.rotation.x = -1.35;
      eye.position.set(x * 0.039, y - 0.005, z);
      shoe.add(eye);
    }
    wire(
      shoe,
      [
        [-0.041, y, z],
        [-0.014, (y + y2) / 2 + 0.009, z + 0.012],
        [0.039, y2, z + 0.022],
      ],
      0.0046,
      lace,
    );
    wire(
      shoe,
      [
        [0.041, y, z],
        [0.019, (y + y2) / 2 + 0.011, z + 0.012],
        [-0.039, y2, z + 0.022],
      ],
      0.0046,
      lace,
    );
  }
  wire(
    shoe,
    [
      [0, 0.226, 0.081],
      [-0.048, 0.236, 0.075],
      [-0.047, 0.254, 0.067],
      [-0.018, 0.252, 0.059],
      [0, 0.226, 0.081],
      [0.045, 0.251, 0.066],
      [0.053, 0.232, 0.087],
      [0, 0.226, 0.081],
    ],
    0.0045,
    lace,
  );
  patch(shoe, 0.075, 0.043, [0, 0.126, 0.22], [-1.1, 0, 0], true);
  patch(shoe, 0.104, 0.038, [0.1 * side, 0.091, 0.103], [0, (side * Math.PI) / 2, 0], false);
}

/** Build one handed high top in stage units, with positive Z extending toward its toe. */
export function moonLoamShoe(side: number): Group {
  const shoe = new Group();
  const blue = paint(0x202b5b, 0.44);
  const berry = paint(0x803d6d, 0.54);
  const deep = paint(0x15142a, 0.88);
  const rubber = paint(0xe1cda9, 0.6);
  const pearl = paint(0xbaa0c4, 0.41);
  shoe.add(
    new Mesh(loft(outsole, 0.45), deep),
    new Mesh(loft(soleBand, 0.36), rubber),
    new Mesh(loft(upper, 0.72), blue),
    new Mesh(loft(upper, 0.72, 0.1, 0.59, -0.16, 0.36, 0.002), berry),
    new Mesh(loft(upper, 0.72, 0.1, 0.59, Math.PI - 0.36, Math.PI + 0.16, 0.002), berry),
    new Mesh(loft(upper, 0.72, 0.73, 1, -0.045, Math.PI + 0.045, 0.003), pearl),
  );
  const tread = paint(0x271a33, 0.89);
  for (let i = 0; i < 13; i++) {
    const z = -0.095 + i * 0.031;
    const w = 0.057 + 0.021 * Math.sin((i * Math.PI) / 14);
    wire(
      shoe,
      [
        [-w, 0.008, z],
        [0, 0.004, z - 0.013],
        [w, 0.008, z],
      ],
      0.008,
      tread,
    );
  }
  decorate(shoe, side);
  return shoe;
}
