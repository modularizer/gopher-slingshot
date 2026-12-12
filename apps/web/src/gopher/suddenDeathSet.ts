/** Miniature football ground: cloth banners, sewn ball, goal rig, and floodlit lawn. */
import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  RepeatWrapping,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
  type Material,
} from "three";
import { disposeTurntableArt } from "./disposeTurntableArt";
import { goalZ, penaltyZ } from "./suddenDeathMotion";

const brass = 0xd9b573;
type XYZ = readonly [number, number, number];

function paintedCanvas(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (ctx) paint(ctx);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}

function groundsTexture() {
  const tex = paintedCanvas(256, 256, (g) => {
    g.fillStyle = "#548246";
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = "#486d3b";
    g.fillRect(128, 0, 128, 256);
    for (let i = 0; i < 2700; i++) {
      g.fillStyle = ["#a6bc64", "#315a32", "#799e46"][i % 3] ?? "#799e46";
      g.globalAlpha = 0.1 + (i % 7) / 19;
      const x = (i * 97.658) % 256;
      const y = (i * 164.377) % 256;
      g.fillRect(x, y, 1, 1 + (i % 4));
      if (x < 6 || x > 250) g.fillRect(x + (x < 6 ? 256 : -256), y, 1, 3);
    }
  });
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.repeat.set(7, 5);
  return tex;
}

function ballTexture() {
  const phi = (1 + Math.sqrt(5)) / 2;
  const axes: Vector3[] = [];
  for (const s of [-1, 1])
    for (const t of [-1, 1])
      axes.push(
        ...(
          [
            [0, s, t * phi],
            [t * phi, 0, s],
            [s, t * phi, 0],
          ] as XYZ[]
        ).map((v) => new Vector3(...v).normalize()),
      );
  return paintedCanvas(256, 128, (ctx) => {
    const image = ctx.createImageData(256, 128);
    const dir = new Vector3();
    for (let y = 0; y < 128; y++)
      for (let x = 0; x < 256; x++) {
        const lat = (Math.PI * y) / 128;
        const lon = (2 * Math.PI * x) / 256;
        dir.set(Math.cos(lon) * Math.sin(lat), Math.cos(lat), Math.sin(lon) * Math.sin(lat));
        const d = Math.max(...axes.map((axis) => dir.dot(axis)));
        const i = 4 * (256 * y + x);
        const base = d > 0.943 ? 32 : d > 0.939 ? 132 : 221;
        const grain = Math.sin(x * 0.71 + y * 11.2) * 5;
        image.data[i] = base + grain;
        image.data[i + 1] = base + 6 + grain;
        image.data[i + 2] = base + (base < 40 ? 14 : 0) + grain;
        image.data[i + 3] = 255;
      }
    ctx.putImageData(image, 0, 0);
  });
}

function groundMarks(root: Group) {
  const paint = new MeshBasicMaterial({ color: 0xe6ead0 });
  function mark(w: number, h: number, x: number, z: number) {
    const m = new Mesh(new PlaneGeometry(w, h), paint);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.009, z);
    root.add(m);
  }
  for (const side of [-1, 1]) {
    mark(0.027, 7.8, side * 4.65, -0.65);
    mark(0.034, 2.06, side * 3.65, -1.64);
    mark(0.034, 0.81, side * 2.92, -2.26);
  }
  mark(7.33, 0.038, 0, -0.61);
  mark(5.85, 0.036, 0, -1.855);
  mark(9.34, 0.037, 0, goalZ);
  const dot = new Mesh(new CircleGeometry(0.067, 20), paint);
  dot.rotation.x = -Math.PI / 2;
  dot.position.set(0, 0.01, penaltyZ);
  root.add(dot);
}

const bar = (root: Group, a: XYZ, b: XYZ, radius: number, mat: Material) => {
  const from = new Vector3(...a);
  const to = new Vector3(...b);
  const axis = to.clone().sub(from);
  const m = new Mesh(new CylinderGeometry(radius, radius, axis.length(), 10), mat);
  m.position.copy(from).lerp(to, 0.5);
  m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), axis.normalize());
  root.add(m);
  return m;
};

function goal(root: Group) {
  const span = 2.31;
  const height = 1.96;
  const back = goalZ - 0.97;
  const poles = new MeshStandardMaterial({ color: 0xf6ebda, roughness: 0.38, metalness: 0.14 });
  for (const x of [-span, span]) {
    bar(root, [x, 0, goalZ], [x, height, goalZ], 0.041, poles);
    bar(root, [x, 0, goalZ], [x, 0, back], 0.024, poles);
    bar(root, [x, 0, back], [x, height, goalZ], 0.019, poles);
  }
  bar(root, [-span, height, goalZ], [span, height, goalZ], 0.041, poles);
  bar(root, [-span, 0, back], [span, 0, back], 0.027, poles);
  const points: Vector3[] = [];
  const cord = (a: XYZ, b: XYZ) => points.push(new Vector3(...a), new Vector3(...b));
  for (let i = 0; i <= 28; i++) {
    const x = -span + (2 * span * i) / 28;
    cord([x, height, goalZ], [x, 0, back]);
  }
  for (let i = 1; i < 14; i++) {
    const t = i / 14;
    const y = height * t;
    const z = back + (goalZ - back) * t;
    cord([-span, y, z], [span, y, z]);
    for (const x of [-span, span]) cord([x, y, z], [x, y, goalZ]);
  }
  for (let i = 0; i < 6; i++)
    for (const x of [-span, span]) {
      const t = i / 6;
      cord([x, 0, back + (goalZ - back) * t], [x, height * t, goalZ]);
    }
  const geo = new BufferGeometry().setFromPoints(points);
  const xyz = geo.getAttribute("position");
  const unflexed = xyz.array.slice();
  const material = new LineBasicMaterial({ color: 0xd4ddc4, transparent: true, opacity: 0.59 });
  const net = new LineSegments(geo, material);
  root.add(net);
  return {
    flex(strength: number, seconds: number) {
      for (let i = 0; i < xyz.count; i++) {
        const k = i * 3;
        const x = unflexed[k] ?? 0;
        const y = unflexed[k + 1] ?? 0;
        const z = unflexed[k + 2] ?? 0;
        const local = Math.max(0, 1 - Math.abs(x - 1.52) / 1.2 - Math.abs(y - 0.75) * 0.73);
        xyz.setZ(
          i,
          z -
            strength * 0.44 * Math.sin(seconds * 22) * local * Math.min(1, Math.abs(z - goalZ) * 2),
        );
      }
      xyz.needsUpdate = true;
    },
    dispose() {
      geo.dispose();
      material.dispose();
    },
  };
}

function bleachers(root: Group) {
  const structure = new MeshStandardMaterial({ color: 0x28423d, roughness: 0.83 });
  const seats = new MeshStandardMaterial({ color: 0x58716a, roughness: 0.95 });
  const group = new Group();
  group.position.z = -5.45;
  root.add(group);
  for (let row = 0; row < 4; row++) {
    const step = new Mesh(
      new BoxGeometry(13.2, 0.2 + row * 0.29, 0.49),
      row % 2 ? structure : seats,
    );
    step.position.set(0, (0.2 + row * 0.29) * 0.5, -0.48 * row);
    group.add(step);
  }
  const peopleMat = new MeshStandardMaterial({ roughness: 0.94, color: 0xffffff });
  const crowd = new InstancedMesh(new SphereGeometry(1, 5, 4), peopleMat, 150);
  const bob = new Object3D();
  const colors = [0x668e75, 0x65877c, 0xa69973, 0x3a625b, 0x708878, 0x967560, 0xa8a087];
  for (let i = 0; i < crowd.count; i++) {
    const row = i % 4;
    const x = (Math.floor(i / 4) - 18) * 0.326 + Math.sin(i * 87) * 0.092 + row * 0.043;
    const size = 0.074 + ((i * 41) % 13) / 480;
    bob.position.set(x, 0.32 + row * 0.29 + Math.sin(i * 21) * 0.053, -0.48 * row + 0.04);
    bob.scale.set(size, size * 1.52, size);
    bob.updateMatrix();
    crowd.setMatrixAt(i, bob.matrix);
    peopleMat.color.setHex(colors[i % colors.length] ?? 0x668e75);
    crowd.setColorAt(i, peopleMat.color);
  }
  peopleMat.color.setHex(0xffffff);
  group.add(crowd);
  const light = new MeshBasicMaterial({ color: 0xffe7af });
  const signs = [
    ["BURROW CITY", -4.55],
    ["PENALTY CUP", 4.55],
  ] as const;
  for (const [text, x] of signs) {
    const panel = new Mesh(new BoxGeometry(2.65, 0.47, 0.09), structure);
    panel.position.set(x, 0.29, -4.82);
    root.add(panel);
    const label = new Mesh(
      new PlaneGeometry(2.6, 0.43),
      new MeshBasicMaterial({
        map: paintedCanvas(384, 64, (ctx) => {
          ctx.fillStyle = "#2c4534";
          ctx.fillRect(0, 0, 384, 64);
          ctx.strokeStyle = "#aeb97d";
          ctx.lineWidth = 2;
          ctx.strokeRect(7, 7, 370, 50);
          ctx.fillStyle = "#e0da9f";
          ctx.font = "bold 29px sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(text, 192, 33);
        }),
      }),
    );
    label.position.copy(panel.position);
    label.position.z += 0.049;
    root.add(label);
  }
  for (const x of [-5.2, 5.2]) {
    bar(root, [x, 0, -5], [x, 3.75, -5], 0.042, structure);
    const bracket = new Mesh(new BoxGeometry(0.88, 0.43, 0.14), structure);
    bracket.position.set(x, 3.78, -5);
    bracket.rotation.y = x > 0 ? -0.13 : 0.19;
    root.add(bracket);
    const lamps = new Group();
    bracket.add(lamps);
    for (const i of [-1, 0, 1])
      for (const y of [-0.091, 0.091]) {
        const lamp = new Mesh(new BoxGeometry(0.227, 0.135, 0.025), light);
        lamp.position.set(i * 0.272, y, 0.081);
        lamps.add(lamp);
      }
    const flag = new Mesh(
      new BoxGeometry(0.29, 0.16, 0.025),
      new MeshStandardMaterial({ color: brass }),
    );
    flag.position.set(x * 0.88, 0.71, -2.6);
    flag.rotation.y = 0.28;
    bar(root, [x * 0.88, 0, -2.6], [x * 0.88, 0.81, -2.6], 0.015, polesMat());
    root.add(flag);
  }
}

function polesMat() {
  return new MeshStandardMaterial({ color: 0xdee2d6, roughness: 0.64 });
}

function shadow(root: Group, size: number, opacity: number) {
  const material = new MeshBasicMaterial({
    color: 0x253422,
    transparent: true,
    opacity,
    depthWrite: false,
    map: paintedCanvas(64, 64, (ctx) => {
      const shade = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
      shade.addColorStop(0, "#ffffff");
      shade.addColorStop(0.46, "#ffffff9c");
      shade.addColorStop(1, "#ffffff00");
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, 64, 64);
    }),
  });
  const m = new Mesh(new PlaneGeometry(size, size * 0.75), material);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.018;
  root.add(m);
  return m;
}

export function suddenDeathSet() {
  const root = new Group();
  const sky = paintedCanvas(8, 256, (ctx) => {
    const sunset = ctx.createLinearGradient(0, 0, 0, 205);
    sunset.addColorStop(0, "#132335");
    sunset.addColorStop(0.38, "#263f56");
    sunset.addColorStop(0.7, "#546976");
    sunset.addColorStop(1, "#798b89");
    ctx.fillStyle = sunset;
    ctx.fillRect(0, 0, 8, 256);
  });
  const pitch = new Mesh(
    new PlaneGeometry(18, 17),
    new MeshStandardMaterial({ map: groundsTexture(), roughness: 0.94 }),
  );
  pitch.rotation.x = -Math.PI / 2;
  pitch.position.z = -1.42;
  root.add(pitch);
  groundMarks(root);
  bleachers(root);
  const frame = goal(root);
  const ball = new Mesh(
    new SphereGeometry(0.171, 26, 18),
    new MeshStandardMaterial({ map: ballTexture(), roughness: 0.57 }),
  );
  root.add(ball);
  const ballShade = shadow(root, 0.52, 0.49);
  const playerShade = [shadow(root, 1.1, 0.49), shadow(root, 1.1, 0.49)] as const;
  return {
    root,
    sky,
    ball,
    ballShade,
    playerShade,
    frame,
    dispose() {
      sky.dispose();
      frame.dispose();
      disposeTurntableArt(root);
    },
  };
}
