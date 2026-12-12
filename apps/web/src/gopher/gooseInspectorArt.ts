/** Feathered, articulated park inspector and its actual in-world inspection props. */
import {
  BoxGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
  type BufferGeometry,
} from "three";
import { contactShadow } from "./dioramaFloor";

type Point = [number, number, number];
const matte = (color: number, roughness = 0.68) => new MeshStandardMaterial({ color, roughness });

function mesh(parent: Group, geometry: BufferGeometry, material: MeshStandardMaterial, at: Point) {
  const item = new Mesh(geometry, material);
  item.position.set(...at);
  parent.add(item);
  return item;
}

function oval(parent: Group, material: MeshStandardMaterial, at: Point, scale: Point) {
  const item = mesh(parent, new SphereGeometry(1, 18, 12), material, at);
  item.scale.set(...scale);
  return item;
}

function pipe(parent: Group, material: MeshStandardMaterial, points: Point[], radius: number) {
  const path = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
  return mesh(parent, new TubeGeometry(path, 20, radius, 9, false), material, [0, 0, 0]);
}

function printedSign(done: boolean): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No 2D canvas for goose inspection sign");
  ctx.fillStyle = done ? "#fff1d1" : "#ffdf77";
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = done ? "#b2342a" : "#2f322c";
  ctx.lineWidth = 14;
  ctx.strokeRect(18, 18, 476, 220);
  ctx.textAlign = "center";
  ctx.fillStyle = "#343231";
  ctx.font = "900 29px system-ui";
  ctx.fillText("DEPT. OF GOOSE SAFETY", 256, 70);
  ctx.fillStyle = done ? "#aa271b" : "#352c20";
  ctx.font = done ? "900 74px system-ui" : "900 47px system-ui";
  ctx.fillText(done ? "FAILED." : "QUESTIONABLE", 256, 155);
  ctx.fillStyle = "#343231";
  ctx.font = "800 26px system-ui";
  ctx.fillText(done ? "(PROBABLY THE EQUIPMENT)" : "PRE-LAUNCH INSPECTION", 256, 211);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function wing(goose: Group, side: number) {
  const hinge = new Group();
  hinge.position.set(side * 0.235, 0.445, -0.012);
  goose.add(hinge);
  const white = matte(0xf8ead7);
  const undertone = matte(0xbeb8a7);
  const cover = oval(hinge, white, [side * 0.038, 0.024, -0.095], [0.106, 0.153, 0.304]);
  cover.rotation.x = -0.15;
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const plume = oval(
      hinge,
      i % 3 === 0 ? undertone : white,
      [side * (0.075 + t * 0.027), 0.066 - t * 0.145, -0.12 - t * 0.127],
      [0.055, 0.036, 0.224 - t * 0.032],
    );
    plume.rotation.x = 0.24 + t * 0.4;
  }
  return hinge;
}

function foot(goose: Group, side: number) {
  const hinge = new Group();
  hinge.position.set(side * 0.118, 0.254, 0.022);
  const orange = matte(0xe19535);
  pipe(
    hinge,
    orange,
    [
      [0, 0, 0],
      [0, -0.098, -0.04],
      [0, -0.211, 0.034],
    ],
    0.031,
  );
  oval(hinge, orange, [0, -0.221, 0.112], [0.084, 0.024, 0.116]);
  for (const toe of [-1, 0, 1])
    oval(hinge, orange, [toe * 0.052, -0.221, 0.181], [0.021, 0.019, 0.062]).rotation.y =
      toe * 0.24;
  goose.add(hinge);
  return hinge;
}

export function createInspector() {
  const root = new Group();
  const goose = new Group();
  const cream = matte(0xfff6e9);
  const orange = matte(0xea872b);
  const yellow = matte(0xffae25);
  const navy = matte(0x202d2a);
  const black = matte(0x20130f, 0.24);
  const glass = matte(0xffedbf, 0.2);
  oval(goose, cream, [0, 0.411, -0.056], [0.276, 0.257, 0.408]);
  const tail = oval(goose, cream, [0, 0.505, -0.382], [0.14, 0.109, 0.25]);
  tail.rotation.x = 0.42;
  const neck = new Group();
  goose.add(neck);
  pipe(
    neck,
    cream,
    [
      [0, 0.512, 0.226],
      [0, 0.765, 0.17],
      [0, 1.015, 0.183],
      [0, 1.219, 0.278],
    ],
    0.098,
  );
  oval(neck, cream, [0, 1.224, 0.295], [0.137, 0.145, 0.176]);
  const bill = new Group();
  bill.position.set(0, 1.18, 0.411);
  neck.add(bill);
  oval(bill, orange, [0, 0.022, 0.083], [0.089, 0.037, 0.135]);
  const jaw = new Group();
  bill.add(jaw);
  oval(jaw, orange, [0, -0.018, 0.084], [0.083, 0.021, 0.128]);
  for (const side of [-1, 1]) {
    oval(neck, navy, [side * 0.115, 1.267, 0.353], [0.035, 0.042, 0.025]);
    oval(neck, black, [side * 0.136, 1.269, 0.361], [0.024, 0.027, 0.023]);
    oval(neck, glass, [side * 0.145, 1.278, 0.372], [0.008, 0.008, 0.009]);
    oval(bill, matte(0x77462f), [side * 0.053, 0.047, 0.08], [0.01, 0.007, 0.015]);
  }
  const helmet = oval(neck, yellow, [0, 1.361, 0.267], [0.166, 0.102, 0.203]);
  helmet.rotation.x = -0.13;
  oval(neck, orange, [0, 1.338, 0.282], [0.185, 0.025, 0.233]);
  oval(neck, yellow, [0, 1.44, 0.275], [0.026, 0.025, 0.134]);
  const vest = oval(goose, yellow, [0, 0.426, -0.068], [0.288, 0.226, 0.351]);
  vest.rotation.x = -0.13;
  for (const side of [-1, 1]) {
    pipe(
      goose,
      glass,
      [
        [side * 0.12, 0.365, 0.225],
        [side * 0.15, 0.45, 0.244],
        [side * 0.13, 0.57, 0.183],
      ],
      0.021,
    );
    oval(goose, navy, [side * 0.183, 0.53, 0.174], [0.053, 0.018, 0.041]);
  }
  const left = foot(goose, -1);
  const right = foot(goose, 1);
  const wings = [wing(goose, -1), wing(goose, 1)] as const;
  root.add(goose);
  const shadow = contactShadow(root);
  return { root, goose, neck, jaw, left, right, wings, shadow };
}

function notice(parent: Group) {
  const sign = new Group();
  const wood = matte(0x825b39);
  const waiting = printedSign(false);
  const failed = printedSign(true);
  mesh(sign, new BoxGeometry(0.77, 0.44, 0.063), wood, [0, 0, 0]);
  const front = matte(0xffffff);
  front.map = waiting;
  mesh(sign, new PlaneGeometry(0.73, 0.407), front, [0, 0, 0.035]);
  parent.add(sign);
  return {
    sign,
    change(done: boolean) {
      front.map = done ? failed : waiting;
    },
    dispose() {
      waiting.dispose();
      failed.dispose();
    },
  };
}

function cones(parent: Group): void {
  const orange = matte(0xd96b28);
  const pale = matte(0xf5edcd, 0.41);
  const rubber = matte(0x3a3030);
  for (const point of [
    [-1.82, 0, 0.55],
    [1.58, 0, -0.34],
    [-1.78, 0, -0.75],
  ] as Point[]) {
    const cone = new Group();
    cone.position.set(...point);
    mesh(cone, new BoxGeometry(0.275, 0.044, 0.275), rubber, [0, 0.013, 0]);
    mesh(cone, new ConeGeometry(0.125, 0.373, 20), orange, [0, 0.209, 0]);
    mesh(cone, new CylinderGeometry(0.048, 0.067, 0.07, 20), pale, [0, 0.214, 0]);
    parent.add(cone);
  }
}

export function gooseInspectorArt() {
  const root = new Group();
  const goose = createInspector();
  const placard = notice(goose.goose);
  cones(root);
  root.add(goose.root);
  const sky = new Color(0xdaceaf);
  return { root, goose, placard, sky };
}
