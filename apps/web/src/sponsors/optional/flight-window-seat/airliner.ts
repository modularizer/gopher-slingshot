/** A220-inspired airframe. Forward loft stations and panel coordinates recover the approved nose. */
import {
  BufferGeometry,
  BoxGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  Path,
  Shape,
  TorusGeometry,
  Vector3,
  type Material,
} from "three";
import { ellipse, paint } from "../../air/airProps";

const centerZ = -0.63;
const stations = [
  [-5.1, -0.185, -0.185, 0],
  [-5.08, -0.084, -0.275, 0.09],
  [-5.02, -0.007, -0.357, 0.19],
  [-4.91, 0.066, -0.434, 0.282],
  [-4.76, 0.138, -0.507, 0.37],
  [-4.57, 0.233, -0.57, 0.448],
  [-4.34, 0.365, -0.619, 0.526],
  [-4.13, 0.51, -0.651, 0.58],
  [-3.94, 0.641, -0.672, 0.617],
  [-3.72, 0.735, -0.683, 0.646],
  [-3.44, 0.78, -0.686, 0.665],
  [-3.12, 0.794, -0.686, 0.67],
  [-2.61, 0.794, -0.686, 0.67],
] as const;
const deck = [
  [
    [-4.57, 0.027],
    [-4.4, 0.58],
    [-4.12, 0.53],
    [-4.18, 0.021],
  ],
  [
    [-4.39, 0.612],
    [-4.21, 1.021],
    [-3.99, 0.955],
    [-4.1, 0.556],
  ],
  [
    [-4.17, 1.043],
    [-3.95, 1.24],
    [-3.785, 1.12],
    [-3.955, 0.986],
  ],
] as const;
type Quad = (typeof deck)[number];

function noseValue(x: number, axis: 1 | 2 | 3): number {
  let i = 0;
  while (i < stations.length - 2 && x > (stations[i + 1]?.[0] ?? 0)) i++;
  const a = stations[i],
    b = stations[i + 1];
  if (!a || !b) return 0;
  const before = stations[Math.max(0, i - 1)] ?? a;
  const after = stations[Math.min(stations.length - 1, i + 2)] ?? b;
  const dx = b[0] - a[0],
    t = Math.max(0, Math.min(1, (x - a[0]) / dx));
  const m0 = ((b[axis] - before[axis]) / (b[0] - before[0])) * dx;
  const m1 = ((after[axis] - a[axis]) / (after[0] - a[0])) * dx;
  const ease = t * t * (3 - 2 * t);
  return (1 - ease) * a[axis] + ease * b[axis] + t * (1 - t) * (m0 * (1 - t) - m1 * t);
}

function radial(x: number): [number, number, number] {
  if (x < -2.61) {
    const crown = noseValue(x, 1),
      keel = noseValue(x, 2);
    return [(crown + keel) * 0.5, (crown - keel) * 0.5, noseValue(x, 3)];
  }
  const t = Math.max(0, (x - 3.56) / 2.45);
  const scale = (1 - Math.min(1, t) ** 1.75) ** 1.07 * 0.995 + 0.005;
  return [0.054 + 0.345 * t * t * (3 - 2 * t), 0.74 * scale, 0.67 * scale];
}

type Surface = (u: number, v: number) => [number, number, number];
function surface(
  w: number,
  h: number,
  point: Surface,
  hole?: (u: number, v: number) => boolean,
): BufferGeometry {
  const vertices: number[] = [],
    indices: number[] = [];
  for (let i = 0; i <= w; i++)
    for (let j = 0; j <= h; j++) {
      vertices.push(...point(i / w, j / h));
    }
  for (let i = 0; i < w; i++)
    for (let j = 0; j < h; j++) {
      if (hole?.((i + 0.5) / w, (j + 0.5) / h)) continue;
      const a = i * (h + 1) + j,
        b = a + h + 1;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function airframePoint(x: number, angle: number, offset = 0): [number, number, number] {
  const [mid, height, width] = radial(x);
  return [
    x,
    mid + (height + offset) * Math.sin(angle),
    centerZ + (width + offset) * Math.cos(angle),
  ];
}

function heroOpening(x: number, angle: number): boolean {
  if (Math.cos(angle) <= 0) return false;
  const y = airframePoint(x, angle)[1] - 0.115;
  const absX = Math.abs(x),
    absY = Math.abs(y);
  // Tessellation only cuts holes well inside the rounded outer frame.
  const r = 0.105;
  return (
    absX < 0.21 &&
    absY < 0.285 &&
    Math.hypot(Math.max(0, absX - 0.21 + r), Math.max(0, absY - 0.285 + r)) < r
  );
}

function blend(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function deckPoint(quad: Quad, side: number, inset: number, offset: number): Surface {
  return (u, v) => {
    u = blend(inset, 1 - inset, u);
    v = blend(inset, 1 - inset, v);
    const x = blend(blend(quad[0][0], quad[1][0], u), blend(quad[3][0], quad[2][0], u), v);
    const az = blend(blend(quad[0][1], quad[1][1], u), blend(quad[3][1], quad[2][1], u), v);
    const [mid, tall, width] = radial(x);
    return [
      x - offset * 0.5,
      mid + (tall + offset) * Math.cos(az),
      centerZ + side * (width + offset) * Math.sin(az),
    ];
  };
}

function rounded<P extends Shape | Path>(s: P, w: number, h: number, r: number): P {
  w *= 0.5;
  h *= 0.5;
  s.moveTo(-w + r, -h);
  s.lineTo(w - r, -h);
  s.quadraticCurveTo(w, -h, w, -h + r);
  s.lineTo(w, h - r);
  s.quadraticCurveTo(w, h, w - r, h);
  s.lineTo(-w + r, h);
  s.quadraticCurveTo(-w, h, -w, h - r);
  s.lineTo(-w, -h + r);
  s.quadraticCurveTo(-w, -h, -w + r, -h);
  return s;
}

function panel(
  w: number,
  h: number,
  radius: number,
  depth: number,
  m: Material,
  glassHole = false,
): Mesh {
  const shape = rounded(new Shape(), w, h, radius);
  if (glassHole) shape.holes.push(rounded(new Path(), w - 0.065, h - 0.065, radius - 0.02));
  return new Mesh(
    new ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 1,
    }),
    m,
  );
}

function cabinWindow(root: Group, frame: Material, glass: Material, x: number, side: number) {
  const hero = x === 0 && side > 0;
  const outer = panel(
    hero ? 0.47 : 0.16,
    hero ? 0.61 : 0.238,
    hero ? 0.13 : 0.057,
    0.018,
    frame,
    hero,
  );
  outer.position.set(x, 0.115, centerZ + (hero ? 0.674 : 0.658) * side);
  outer.rotation.y = side > 0 ? 0 : Math.PI;
  root.add(outer);
  if (!hero) {
    const pane = panel(0.114, 0.185, 0.039, 0.009, glass);
    pane.position.z = 0.024;
    outer.add(pane);
  }
}

function windows(root: Group, frame: Material) {
  const glass = paint(0x567b8d, 0.24),
    closedBlind = paint(0xdfd7c0, 0.88);
  const positions = [
    -2.08, -1.7, -1.32, -0.94, -0.56, 0, 0.56, 0.94, 1.32, 1.7, 2.08, 2.46, 2.84, 3.22,
  ];
  for (const side of [-1, 1]) {
    const door = panel(0.3, 0.68, 0.1, 0.005, frame, true);
    door.position.set(-2.66, 0.09, centerZ + 0.656 * side);
    door.rotation.y = side > 0 ? 0 : Math.PI;
    root.add(door);
    for (const [i, x] of positions.entries()) {
      cabinWindow(root, frame, i % 3 ? glass : closedBlind, x, side);
    }
  }
}

function wing(root: Group, sign: number, body: Material) {
  const wingMesh = new Mesh(
    surface(44, 32, (u, v) => {
      const a = v * Math.PI * 2;
      const chord = 1.74 * (1 - 0.69 * u);
      const x = -0.7 + 1.49 * u + chord * (0.45 - 0.5 * Math.cos(a));
      return [
        x,
        -0.49 + 0.19 * u ** 12 + 0.09 * Math.sin(a) * (1 - 0.76 * u),
        centerZ + sign * (0.41 + 3.56 * u),
      ];
    }),
    body,
  );
  root.add(wingMesh);
  const engine = new Group();
  const metal = paint(0x4c6772, 0.29),
    realDark = paint(0x151f27, 0.51);
  engine.position.set(0.36, -0.67, centerZ + sign * 1.39);
  const casing = new Mesh(new CylinderGeometry(0.27, 0.3, 0.81, 24), body);
  casing.rotation.z = Math.PI * 0.5;
  engine.add(casing);
  const ring = new Mesh(new TorusGeometry(0.247, 0.037, 9, 31), metal);
  ring.rotation.y = Math.PI / 2;
  ring.position.x = -0.423;
  engine.add(ring);
  ellipse(engine, realDark, -0.416, 0, 0, 0.021, 0.225, 0.225, 18);
  ellipse(engine, metal, -0.45, 0, 0, 0.054, 0.052, 0.052, 16);
  for (let i = 0; i < 10; i += 1) {
    const angle = (i * 2 * Math.PI) / 10;
    const blade = ellipse(
      engine,
      metal,
      -0.443,
      0.14 * Math.cos(angle),
      0.14 * Math.sin(angle),
      0.009,
      0.097,
      0.018,
      8,
    );
    blade.rotation.x = angle + 0.18;
  }
  root.add(engine);
}

function fins(root: Group, livery: Material, body: Material): void {
  const vertical = new Shape();
  vertical.moveTo(3.22, 0.39);
  vertical.lineTo(4.47, 1.91);
  vertical.lineTo(4.68, 1.91);
  vertical.lineTo(5.03, 0.35);
  vertical.closePath();
  const tail = new Mesh(
    new ExtrudeGeometry(vertical, {
      depth: 0.05,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.018,
      bevelSegments: 2,
    }),
    livery,
  );
  tail.position.z = centerZ - 0.023;
  root.add(tail);
  for (const side of [-1, 1]) {
    const rudder = new Mesh(
      surface(16, 16, (u, v) => {
        const a = v * Math.PI * 2;
        return [
          3.99 + 0.69 * u + 0.44 * Math.cos(a) * (1 - u * 0.83),
          0.32 + 0.04 * Math.sin(a),
          centerZ + side * 1.18 * u,
        ];
      }),
      body,
    );
    root.add(rudder);
  }
}

export function airliner() {
  const root = new Group();
  root.name = "Window Seat · rebuilt low-radome airliner";
  const body = new MeshPhysicalMaterial({
    color: 0xe0edf0,
    clearcoat: 0.8,
    roughness: 0.31,
    side: DoubleSide,
  });
  const frame = paint(0x151e2a, 0.37);
  frame.side = DoubleSide;
  const hull = new Mesh(
    surface(
      254,
      96,
      (u, v) => airframePoint(blend(-5.1, 6.01, u), v * Math.PI * 2),
      (u, v) => heroOpening(blend(-5.1, 6.01, u), v * Math.PI * 2),
    ),
    body,
  );
  root.add(hull);
  const livery = paint(0x0b697a, 0.38);
  livery.side = DoubleSide;
  const gold = paint(0xc39348, 0.62);
  gold.side = DoubleSide;
  for (const side of [-1, 1]) {
    for (const [material, theta, half] of [
      [livery, -0.71, 0.028],
      [gold, -0.756, 0.011],
    ] as const)
      root.add(
        new Mesh(
          surface(84, 4, (u, v) =>
            airframePoint(
              blend(-3.88, 4.42, u),
              (side > 0 ? 0 : Math.PI) + side * (theta + half * (v - 0.5)),
              0.006,
            ),
          ),
          material,
        ),
      );
    for (const [i, pane] of deck.entries()) {
      const darkGlass = new MeshPhysicalMaterial({
        color: [0x254659, 0x2c5263, 0x244653][i] ?? 0x254659,
        clearcoat: 1,
        metalness: 0.15,
        roughness: 0.2,
        side: DoubleSide,
      });
      root.add(
        new Mesh(surface(22, 18, deckPoint(pane, side, 0, 0.005)), frame),
        new Mesh(surface(22, 18, deckPoint(pane, side, 0.065, 0.008)), darkGlass),
      );
    }
    wing(root, side, body);
  }
  windows(root, frame);
  fins(root, livery, body);
  const slot = new Group();
  slot.position.set(0.01, -0.345, -0.33);
  slot.scale.setScalar(0.73);
  const cabin = new Mesh(new BoxGeometry(0.62, 0.68, 0.04), paint(0x304755));
  cabin.position.set(0.012, 0.105, -0.49);
  const seat = new Mesh(new BoxGeometry(0.19, 0.52, 0.06), paint(0x466685));
  seat.position.set(0.17, 0.037, -0.395);
  root.add(slot, cabin, seat);
  const shade = panel(0.394, 0.536, 0.1, 0.012, paint(0xd7d2bd));
  shade.position.copy(new Vector3(0, 0.65, 0.026));
  root.add(shade);
  return { root, slot, shade };
}
