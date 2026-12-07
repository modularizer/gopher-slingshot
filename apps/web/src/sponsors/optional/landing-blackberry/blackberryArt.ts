/** Recovered from the approved shot reference: brambles, ripe berries, and non-injury juice stains. */
import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const stemAxis = new Vector3(0, 1, 0);
const tau = Math.PI * 2;
const golden = 2.399963;
const seed = (i: number): number => ((Math.sin(17.47 + 76.3 * i) * 92341.341) % 1) + 1;
const shapeSeed = (i: number): number => seed(i) % 1;

function clusterGeometry() {
  const coats = ["#160d24", "#2b163d", "#392148", "#251533"].map((color) => new Color(color));
  const drupelets = Array.from({ length: 34 }, (_, i) => {
    const y = -1 + i / 16.5;
    const r = Math.sqrt(Math.max(0, 1 - y * y)) * 0.13;
    const piece = new SphereGeometry(0.041 + 0.015 * shapeSeed(i + 5), 7, 6).translate(
      Math.cos(i * golden) * r,
      y * 0.176,
      Math.sin(i * golden) * r,
    );
    const color = coats[i % coats.length] ?? new Color("#2b163d");
    const values = Array.from({ length: piece.getAttribute("position").count }, () =>
      color.toArray(),
    ).flat();
    piece.setAttribute("color", new Float32BufferAttribute(values, 3));
    return piece;
  });
  const result = mergeGeometries(drupelets);
  for (const piece of drupelets) piece.dispose();
  return result;
}

function leafGeometry(): BufferGeometry {
  const positions: number[] = [];
  const tones: number[] = [];
  const ids: number[] = [];
  const rows = 12;
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const bow = Math.sin(t * Math.PI);
    const width = 0.21 * bow * (i % 2 ? 0.86 : 1);
    positions.push(
      -width,
      t * 0.64,
      -0.06 * bow,
      0,
      t * 0.64,
      0.022 * bow,
      width,
      t * 0.64,
      -0.033 * bow,
    );
    tones.push(0.81, 0.84, 0.78, 1.1, 1.12, 0.95, 0.91, 0.96, 0.89);
    if (i < rows) {
      const a = i * 3;
      ids.push(a, a + 3, a + 1, a + 3, a + 4, a + 1, a + 1, a + 4, a + 2, a + 4, a + 5, a + 2);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(tones, 3));
  geometry.setIndex(ids);
  geometry.computeVertexNormals();
  return geometry;
}

function stemSpan(a: Vector3, b: Vector3, geometry: CylinderGeometry, paint: MeshStandardMaterial) {
  const twig = new Mesh(geometry, paint);
  const axis = new Vector3().subVectors(b, a);
  twig.position.copy(a).lerp(b, 0.5);
  twig.scale.y = axis.length();
  twig.quaternion.setFromUnitVectors(stemAxis, axis.normalize());
  return twig;
}

export function blackberryArt() {
  const bramble = new Group();
  const fruitPaint = new MeshStandardMaterial({ vertexColors: true, roughness: 0.43 });
  const leafPaint = ["#436826", "#294f21", "#3c652d", "#1c4124"].map(
    (color) =>
      new MeshStandardMaterial({ color, roughness: 0.89, side: DoubleSide, vertexColors: true }),
  );
  const berries = clusterGeometry();
  const leaf = leafGeometry();
  const twig = new CylinderGeometry(0.008, 0.019, 1, 6);
  const wood = new MeshStandardMaterial({ color: "#61452e", roughness: 0.91 });
  for (let branch = 0; branch < 17; branch++) {
    const side = branch < 8 ? -1 : 1;
    const s = shapeSeed(branch * 3);
    const rank = shapeSeed(branch * 3 + 1);
    const center = branch >= 13;
    const root = new Vector3(
      center ? (s - 0.5) * 1.35 : side * (0.71 + s * 0.73),
      0.015,
      center ? -0.94 - rank * 0.34 : -0.43 + rank * 0.65,
    );
    const joint = root
      .clone()
      .add(new Vector3(side * (0.48 - s * 0.63), 0.46 + rank * 0.74, -0.09));
    const end = joint.clone().add(new Vector3(side * (0.28 - rank * 0.5), 0.26, -0.23 + s * 0.41));
    bramble.add(stemSpan(root, joint, twig, wood), stemSpan(joint, end, twig, wood));
    for (let i = 0; i < 7; i++) {
      const angle = (i * tau) / 7 + branch * golden;
      const blade = new Mesh(leaf, leafPaint[(branch + i) % leafPaint.length]);
      blade.position.copy(root).lerp(end, 0.36 + (i / 7) * 0.64);
      blade.rotation.set(-0.98 + s * 0.49 + 0.24 * Math.sin(angle), Math.PI * 0.19, angle);
      blade.scale.setScalar(0.71 + rank * 0.45);
      bramble.add(blade);
    }
    if (branch % 2 === 0 || branch === 9) {
      const berry = new Mesh(berries, fruitPaint);
      berry.position.copy(joint).add(new Vector3(side * 0.11, -0.14, 0.21));
      berry.scale.setScalar(0.7 + rank * 0.41);
      bramble.add(berry);
    }
  }
  const dropped = Array.from({ length: 6 }, (_, i) => {
    const berry = new Mesh(berries, fruitPaint);
    berry.position.set(-1.5 + i * 0.52, 0.094, 0.82 + shapeSeed(i + 53) * 0.44);
    berry.rotation.set(i * 0.67, i * 0.26, i * 0.9);
    berry.scale.setScalar(0.42 + shapeSeed(i + 78) * 0.35);
    bramble.add(berry);
    return berry;
  });
  const fruit = new Mesh(berries, fruitPaint);
  bramble.add(fruit);
  return { bramble, fruit, dropped };
}

export function juiceStain() {
  const stains = new Group();
  const shape = new SphereGeometry(1, 12, 6);
  const jam = new MeshStandardMaterial({ color: "#5b2469", roughness: 0.84, emissive: "#210d2a" });
  for (let i = 0; i < 14; i++) {
    const u = (i % 7) - 3;
    const v = (i > 6 ? 1 : -1) * (shapeSeed(i + 70) * 0.055 + 0.01);
    const patch = new Mesh(shape, jam);
    patch.position.set(u * 0.029 + 0.014 * Math.sin(i), v, -0.028 * (Math.abs(u) / 3) ** 2);
    const blotch = 0.025 + 0.022 * shapeSeed(i + 20);
    patch.scale.set(blotch, blotch * (0.58 + shapeSeed(i + 42) * 0.35), 0.009);
    patch.rotation.z = i * 0.82;
    stains.add(patch);
  }
  return stains;
}
