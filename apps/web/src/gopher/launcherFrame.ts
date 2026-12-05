/** Builds nine physical-looking game props from the original SVG silhouettes and palettes. */
import type { Group, Mesh, MeshStandardMaterial } from "three";
import type { LauncherId } from "./launcherMotion";
import {
  bulb,
  cylinder,
  leaf,
  plate,
  ring,
  tube,
  type Coats,
  type Point,
} from "./launcherModelParts";

type Side = -1 | 1;
const SIDES: readonly Side[] = [-1, 1];

export interface LauncherFrame {
  anchors: [Point, Point];
  rings: Mesh[];
  boosters: Mesh[];
}

interface BranchStyle {
  width: number;
  height: number;
  shaft: number;
  fork: number;
  bend: number;
  foot: number;
}
type BranchId = "grass" | "toothpick" | "sapling" | "neighborhood" | "region";
const BRANCHES: Record<BranchId, BranchStyle> = {
  grass: { width: 0.49, height: 1.6, shaft: 0.046, fork: 0.035, bend: -0.058, foot: 0.16 },
  toothpick: { width: 0.46, height: 1.62, shaft: 0.066, fork: 0.047, bend: 0.0, foot: 0.11 },
  sapling: { width: 0.58, height: 1.69, shaft: 0.089, fork: 0.055, bend: -0.11, foot: 0.09 },
  neighborhood: { width: 0.55, height: 1.68, shaft: 0.091, fork: 0.07, bend: 0.055, foot: 0.085 },
  region: { width: 0.59, height: 1.7, shaft: 0.154, fork: 0.105, bend: 0.032, foot: 0.14 },
};
type MetalId = "country" | "continent" | "orbital" | "planet";
const TECH: Record<MetalId, { width: number; height: number; weight: number; sweep: number }> = {
  country: { width: 0.57, height: 1.65, weight: 0.087, sweep: 0.0 },
  continent: { width: 0.62, height: 1.68, weight: 0.097, sweep: 0.015 },
  orbital: { width: 0.61, height: 1.65, weight: 0.109, sweep: 0.06 },
  planet: { width: 0.65, height: 1.69, weight: 0.147, sweep: 0.18 },
};

function wrapToothpick(body: Group, m: Coats, height: number): void {
  for (let i = 0; i < 4; i++) {
    const wrap = ring(body, m.orange, [0, 0.3 + i * 0.029, 0], 0.071, 0.013);
    wrap.rotation.set(Math.PI / 2 - 0.24, 0.11 * i, 0);
  }
  plate(body, m.orange, [-0.11, 0.35, 0.04], [0.16, 0.018, 0.038], 0.51);
  for (const side of SIDES) {
    plate(body, m.bark, [side * 0.439, height - 0.051, 0.023], [0.086, 0.018, 0.048], -side * 0.55);
  }
}

function branchDetails(id: BranchId, body: Group, m: Coats, style: BranchStyle): void {
  switch (id) {
    case "grass":
      leaf(body, m, [-0.24, 1.15, 0.015], 0.27, 2.92);
      leaf(body, m, [0.23, 1.08, 0.013], 0.24, 0.54);
      leaf(body, m, [0.02, 0.27, 0.045], 0.42, 1.73);
      return;
    case "toothpick":
      wrapToothpick(body, m, style.height);
      return;
    case "sapling":
      leaf(body, m, [-0.33, 1.38, 0.02], 0.34, 2.96);
      leaf(body, m, [0.38, 1.32, 0.01], 0.36, 0.59);
      leaf(body, m, [0.01, 0.56, 0.09], 0.28, 1.2);
      for (const s of SIDES) {
        tube(body, m.bark, 0.032, [
          [0, 0.18, 0],
          [s * 0.11, 0.12, 0.06],
          [s * 0.25, 0.07, 0.13],
        ]);
      }
      return;
    case "neighborhood":
      leaf(body, m, [-0.39, 1.43, 0.025], 0.3, 3.01);
      bulb(body, m.bark, [-0.024, 0.59, 0.08], [0.039, 0.058, 0.016]);
      for (let i = 0; i < 3; i++) {
        ring(body, m.elastic, [0, 0.24 + i * 0.037, 0], 0.087, 0.011).rotation.x = 1.41;
      }
      return;
    case "region":
      leaf(body, m, [-0.007, 0.47, 0.16], 0.16, 1.29);
      cylinder(body, m.gold, [0, style.foot + 0.035, 0], style.shaft * 1.03, 0.075);
      for (const s of SIDES) {
        const p: Point = [s * style.width * 0.96, style.height - 0.077, 0];
        cylinder(body, m.gold, p, style.fork * 1.21, 0.12).rotation.z = -s * 0.42;
        mount(body, m, s, style.width * 0.96, style.height - 0.077, m.gold, m.bark);
      }
  }
}

function growBranch(id: BranchId, body: Group, m: Coats): LauncherFrame {
  const style = BRANCHES[id];
  const { width, height, shaft, fork, bend, foot } = style;
  const base = id === "grass" ? m.sage : id === "toothpick" ? m.grain : m.wood;
  const bright = id === "grass" ? m.lime : id === "toothpick" ? m.elastic : m.grain;
  const thick = id === "region";
  tube(body, base, shaft, [
    [0, foot, 0],
    [bend * 0.58, 0.49, -0.02],
    [bend * 0.37, 0.76, 0],
    [0, 0.94, 0],
  ]);
  bulb(body, base, [0, foot, 0], [shaft, shaft, shaft]);
  bulb(body, base, [0, 0.91, 0], [shaft, shaft, shaft]);
  if (id !== "toothpick") {
    tube(body, bright, shaft * 0.082, [
      [-shaft / 3, foot + 0.12, shaft * 0.96],
      [bend * 0.38 - shaft / 3, 0.47, shaft * 0.92 - 0.02],
      [-shaft / 5, 0.71, shaft * 0.78],
    ]);
  }
  for (const s of SIDES) {
    const tip: Point = [s * width, height, 0];
    const elbowY = id === "toothpick" ? 1.3 : 1.38;
    tube(body, base, fork, [[0, 0.9, 0], [s * width * 0.64, elbowY, s * bend * 0.48], tip]);
    bulb(body, base, tip, [fork, fork * (id === "toothpick" ? 1.55 : 1), fork]);
    if (thick) {
      tube(body, bright, 0.013, [
        [s * 0.1, 1.02, 0.075],
        [s * 0.27, 1.22, 0.095],
        [s * 0.39, 1.4, 0.093],
      ]);
    }
  }
  branchDetails(id, body, m, style);
  return {
    anchors: [
      [-width, height, fork * 0.85],
      [width, height, fork * 0.85],
    ],
    rings: [],
    boosters: [],
  };
}

function mount(
  body: Group,
  m: Coats,
  side: Side,
  width: number,
  y: number,
  rim: MeshStandardMaterial,
  inset: MeshStandardMaterial,
): void {
  const x = side * width;
  cylinder(body, m.navy, [x, y, 0.06], 0.139, 0.16).rotation.x = Math.PI / 2;
  cylinder(body, rim, [x, y, 0.146], 0.107, 0.043).rotation.x = Math.PI / 2;
  cylinder(body, inset, [x, y, 0.174], 0.047, 0.036, 8).rotation.x = Math.PI / 2;
}

function rocketPods(body: Group, m: Coats): Mesh[] {
  return SIDES.map((s) => {
    const axis = s * 0.79;
    const shell = cylinder(body, m.navy, [axis, 1.135, -0.02], 0.156, 0.58, 9);
    shell.rotation.z = -s * 0.06;
    bulb(body, m.alloy, [axis + s * 0.026, 1.43, -0.02], [0.145, 0.15, 0.145]);
    const stripe = cylinder(body, m.orange, [axis, 1.14, -0.02], 0.16, 0.31, 9);
    stripe.rotation.z = shell.rotation.z;
    cylinder(body, m.steel, [axis - s * 0.021, 0.91, -0.02], 0.144, 0.1, 9);
    plate(body, m.orange, [axis + s * 0.15, 0.95, -0.02], [0.12, 0.33, 0.076], -s * 0.25);
    const flame = bulb(body, m.orange, [axis - s * 0.027, 0.69, -0.018], [0.11, 0.19, 0.11]);
    const core = bulb(body, m.gold, [0, -0.17, 0.22], [0.62, 0.72, 0.61]);
    flame.add(core);
    flame.visible = false;
    return flame;
  });
}

function orbitalCrown(body: Group, m: Coats): Mesh[] {
  const points: Point[] = [
    [-0.84, 1.49, -0.13],
    [-0.56, 1.73, -0.18],
    [0, 1.86, -0.21],
    [0.56, 1.73, -0.18],
    [0.84, 1.49, -0.13],
  ];
  tube(body, m.navy, 0.072, points);
  tube(
    body,
    m.gold,
    0.043,
    points.map(([x, y, z]) => [x, y + 0.02, z + 0.043]),
  );
  for (const s of SIDES) bulb(body, m.glow, [s * 0.84, 1.49, -0.1], [0.074, 0.074, 0.074]);
  return [ring(body, m.glow, [0, 1.33, -0.14], 0.61, 0.016, Math.PI * 1.52)];
}

function planetReactors(body: Group, m: Coats, width: number, y: number): Mesh[] {
  return SIDES.flatMap((s) => {
    const x = s * width;
    bulb(body, m.glow, [x, y, 0.08], [0.17, 0.17, 0.12]);
    const a = ring(body, m.metal, [x, y, 0.12], 0.173, 0.034, Math.PI * 1.65);
    const b = ring(body, m.light, [x, y, 0.19], 0.12, 0.024, Math.PI * 1.34);
    a.rotation.set(0.35, s * 0.23, s);
    b.rotation.set(-0.17, s * 0.29, s);
    bulb(body, m.light, [x, y, 0.2], [0.062, 0.062, 0.042]);
    return [a, b];
  });
}

function makeMetal(id: MetalId, body: Group, m: Coats): LauncherFrame {
  const { width, height, weight, sweep } = TECH[id];
  const fancy = id === "planet" || id === "orbital";
  tube(body, m.alloy, weight, [
    [0, 0.1, 0],
    [0, 0.38, 0],
    [0, 0.63, 0.005],
    [0, 0.86, 0.02],
  ]);
  cylinder(body, m.navy, [0, 0.32, 0.017], weight + 0.038, 0.49, 8);
  for (let i = 0; i < 4; i++) {
    const mat = id === "continent" ? m.orange : fancy ? m.glow : m.metal;
    plate(body, mat, [0, 0.15 + i * 0.101, weight + 0.058], [(weight + 0.02) * 1.45, 0.026, 0.026]);
  }
  for (const s of SIDES) {
    const p: Point[] = [
      [0, 0.72, 0.014],
      [s * width * 0.47, 1.02, 0],
      [s * (width * 0.78 + sweep), 1.31, -0.02],
      [s * width, height, 0],
    ];
    tube(body, m.navy, weight + 0.02, p);
    tube(
      body,
      m.alloy,
      weight * 0.73,
      p.map(([x, y, z]) => [x, y, z + weight * 0.54]),
    );
    const rib = p.map<Point>(([x, y, z]) => [x, y, z + weight * 1.035]);
    tube(body, fancy ? m.glow : m.steel, weight * 0.21, rib);
    if (id !== "planet")
      mount(body, m, s, width, height, fancy ? m.gold : m.steel, fancy ? m.glow : m.alloy);
  }
  return {
    anchors: [
      [-width, height, 0.184],
      [width, height, 0.184],
    ],
    ...metalExtras(id, body, m),
  };
}

function metalExtras(
  id: MetalId,
  body: Group,
  m: Coats,
): Pick<LauncherFrame, "rings" | "boosters"> {
  const { width, height } = TECH[id];
  if (id === "orbital") return { rings: orbitalCrown(body, m), boosters: [] };
  if (id === "planet") return { rings: planetReactors(body, m, width, height), boosters: [] };
  if (id === "continent") return { rings: [], boosters: rocketPods(body, m) };
  return { rings: [], boosters: [] };
}

/** Build an individual launcher frame, including fork attachment points and moving prop meshes. */
export function makeFrame(id: LauncherId, body: Group, materials: Coats): LauncherFrame {
  switch (id) {
    case "grass":
    case "toothpick":
    case "sapling":
    case "neighborhood":
    case "region":
      return growBranch(id, body, materials);
    case "country":
    case "continent":
    case "orbital":
    case "planet":
      return makeMetal(id, body, materials);
  }
}
