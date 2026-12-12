/** A poured concrete puddle, cast tracks and tiny jobsite sign in the existing launch set. */
import {
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Vector3,
  BoxGeometry,
  CylinderGeometry,
} from "three";

const wetCenter = { x: 0.05, z: 0.34 };
const gray = new Color("#747a73");
const dry = new Color("#514f49");
const lip = new Color("#b0aba0");

function rim(theta: number): number {
  return (
    1 +
    0.067 * Math.cos(theta * 3 + 0.43) +
    0.043 * Math.cos(theta * 8 - 0.7) +
    0.022 * Math.sin(theta * 15 + 1.14)
  );
}

/** Wide, low poured surface, with a nonuniform edge thick enough to catch the scene light. */
function surfaceMesh(): Mesh {
  const verts: number[] = [];
  const cols: number[] = [];
  const indexes: number[] = [];
  const rings = 15;
  const slices = 72;
  const col = new Color();
  for (let j = 0; j <= rings; j++) {
    const t = j / rings;
    for (let i = 0; i < slices; i++) {
      const angle = (i / slices) * Math.PI * 2;
      const radius = t * rim(angle);
      const x = 1.48 * radius * Math.cos(angle);
      const z = radius * Math.sin(angle) * 1.07;
      const ripple = Math.sin(x * 10 + z * 11) * Math.cos(z * 15 - x * 3) * 0.0045;
      const edge = Math.max(0, (t - 0.91) / 0.09);
      const y = 0.056 - 0.049 * edge ** 1.65 + ripple * (1 - edge);
      verts.push(x, y, z);
      col.copy(gray).lerp(dry, edge ** 1.7 * 0.68 + 0.12 * Math.sin(z * 11) ** 2);
      col.lerp(lip, Math.max(0, 1 - Math.abs(t - 0.91) * 19) * 0.29);
      cols.push(col.r, col.g, col.b);
      if (j !== rings) {
        const a = j * slices + i;
        const b = j * slices + ((i + 1) % slices);
        indexes.push(a, b, a + slices, b, b + slices, a + slices);
      }
    }
  }
  const geom = new BufferGeometry();
  geom.setAttribute("position", new Float32BufferAttribute(verts, 3));
  geom.setAttribute("color", new Float32BufferAttribute(cols, 3));
  geom.setIndex(indexes);
  geom.computeVertexNormals();
  const mat = new MeshStandardMaterial({
    vertexColors: true,
    side: DoubleSide,
    metalness: 0.035,
    roughness: 0.43,
  });
  return new Mesh(geom, mat);
}

function ellipsoid(
  material: MeshBasicMaterial | MeshStandardMaterial,
  dx: number,
  dz: number,
): Mesh {
  const mark = new Mesh(new CircleGeometry(1, 16), material);
  mark.rotation.x = -Math.PI / 2;
  mark.scale.set(dx, dz, 1);
  return mark;
}

function pawPads(mark: Group, material: MeshBasicMaterial): void {
  const palm = ellipsoid(material, 0.078, 0.101);
  palm.position.z = 0.029;
  mark.add(palm);
  for (let i = 0; i < 3; i += 1) {
    const toe = ellipsoid(material, 0.023, 0.044);
    toe.position.set(0.05 * (i - 1), 0, -0.084 + 0.015 * Math.abs(i - 1));
    toe.rotation.z = 0.14 * (i - 1);
    mark.add(toe);
  }
}

function pressedTrack(
  pressedInk: MeshBasicMaterial,
  rimInk: MeshBasicMaterial,
  trackedInk: MeshBasicMaterial,
): Group {
  const track = new Group();
  const highlight = new Group();
  const depression = new Group();
  const wetMud = new Group();
  pawPads(highlight, rimInk);
  pawPads(depression, pressedInk);
  pawPads(wetMud, trackedInk);
  highlight.scale.setScalar(1.09);
  highlight.position.set(0.008, -0.002, 0.01);
  wetMud.visible = false;
  wetMud.name = "mud";
  track.add(highlight, depression, wetMud);
  return track;
}

function paintWarning(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 384;
  canvas.height = 192;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#ffd35b";
    ctx.fillRect(0, 0, 384, 192);
    ctx.fillStyle = "#342b23";
    for (let x = -32; x < 388; x += 38) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 19, 0);
      ctx.lineTo(x + 42, 21);
      ctx.lineTo(x + 23, 21);
      ctx.fill();
    }
    ctx.textAlign = "center";
    ctx.font = "900 61px system-ui";
    ctx.fillText("WET", 192, 91);
    ctx.fillText("CEMENT", 192, 153);
    ctx.fillStyle = "#e8ab41";
    ctx.fillRect(0, 180, 384, 12);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function warningSign(): Group {
  const sign = new Group();
  const wood = new MeshStandardMaterial({ color: 0x654227, roughness: 0.9 });
  const board = new Mesh(new BoxGeometry(0.44, 0.234, 0.028), wood);
  const print = new Mesh(
    new PlaneGeometry(0.43, 0.224),
    new MeshBasicMaterial({ map: paintWarning(), side: DoubleSide }),
  );
  print.position.z = 0.015;
  board.position.y = 0.28;
  board.rotation.z = 0.08;
  board.add(print);
  const stake = new Mesh(new BoxGeometry(0.042, 0.31, 0.035), wood);
  stake.position.set(0, 0.149, -0.034);
  sign.add(stake, board);
  sign.position.set(-0.94, 0.02, 0.81);
  sign.rotation.y = 0.38;
  return sign;
}

export function makeCementGround() {
  // Own every material here. It can disappear while the rest of the launch scene stays mounted.
  const root = new Group();
  root.name = "Wet Cement landing prank";
  root.position.set(wetCenter.x, 0.003, wetCenter.z);
  root.add(surfaceMesh(), warningSign());
  const pressedInk = new MeshBasicMaterial({
    color: 0x49514d,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });
  const rimInk = new MeshBasicMaterial({
    color: 0xc1c4b7,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const trackedInk = new MeshBasicMaterial({
    color: 0x8e998e,
    transparent: true,
    opacity: 0.89,
    depthWrite: false,
  });

  const prints = Array.from({ length: 7 }, (_, index) => {
    const track = pressedTrack(pressedInk, rimInk, trackedInk);
    const direction = index % 2 ? -1 : 1;
    track.position.set(0.63 + direction * 0.13 + index * 0.026, 0.067, -0.48 + index * 0.235);
    track.rotation.y = Math.PI + direction * 0.22 - index * 0.025;
    root.add(track);
    return track;
  });
  const scrapes = new Group();
  const streakMat = new MeshBasicMaterial({
    color: 0xadb0a7,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const glintMat = new MeshBasicMaterial({
    color: 0xcdd6cd,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  for (let i = 0; i < 12; i += 1) {
    const glint = ellipsoid(glintMat, 0.11 + (i % 3) * 0.054, 0.009 + (i % 4) * 0.004);
    glint.position.set(-0.75 + i * 0.11, 0.065, -0.22 + (i % 5) * 0.14);
    glint.rotation.z = -0.44 + i * 0.023;
    root.add(glint);
  }
  for (let i = 0; i < 5; i += 1) {
    const streak = ellipsoid(streakMat, 0.087, 0.255 - (i % 3) * 0.041);
    streak.position.set(0.75 + (i - 2) * 0.073, 0.071, 0.065 + (i % 4) * 0.029);
    streak.rotation.z = -0.54;
    scrapes.add(streak);
  }
  root.add(scrapes);
  return { root, prints, scrapes, streakMat };
}

const yAxis = new Vector3(0, 1, 0);
export function makeCementBroom() {
  const root = new Group();
  const handle = new Mesh(
    new CylinderGeometry(0.013, 0.018, 1, 7),
    new MeshStandardMaterial({ color: 0x805a33, roughness: 0.8 }),
  );
  const head = new Group();
  const timber = new Mesh(
    new BoxGeometry(0.29, 0.045, 0.107),
    new MeshStandardMaterial({ color: 0xbb853e, roughness: 0.82 }),
  );
  timber.position.y = 0.055;
  const bristles = new Mesh(
    new BoxGeometry(0.267, 0.044, 0.095),
    new MeshStandardMaterial({ color: 0x5a442f, roughness: 1 }),
  );
  bristles.position.y = 0.015;
  head.add(timber, bristles);
  root.add(handle, head);
  const difference = new Vector3();
  const step = new Quaternion();
  return {
    root,
    pose(tip: Vector3, hand: Vector3): void {
      difference.copy(hand).sub(tip);
      head.position.copy(tip);
      head.rotation.y = -0.35 - 0.46 * (tip.z - 0.2);
      handle.position.copy(tip).addScaledVector(difference, 0.56);
      handle.scale.y = difference.length() * 1.12;
      handle.quaternion.copy(step.setFromUnitVectors(yAxis, difference.normalize()));
    },
  };
}
