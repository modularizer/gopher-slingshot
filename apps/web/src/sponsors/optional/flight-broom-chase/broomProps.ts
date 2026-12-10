/** Handmade broom, striped scarf and articulated golden game ball. */
import {
  CatmullRomCurve3,
  Group,
  Mesh,
  MeshStandardMaterial,
  TorusGeometry,
  TubeGeometry,
  Vector3,
  type Material,
} from "three";
import { ellipse, paint } from "../../air/airProps";

const point = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);

function tube(group: Group, material: Material, radius: number, points: Vector3[]): Mesh {
  const mesh = new Mesh(new TubeGeometry(new CatmullRomCurve3(points), 10, radius, 7), material);
  group.add(mesh);
  return mesh;
}

function band(group: Group, material: Material, radius: number, width: number): Mesh {
  const mesh = new Mesh(new TorusGeometry(radius, width, 8, 22), material);
  group.add(mesh);
  return mesh;
}

export function makeBroom(): Group {
  const broom = new Group();
  broom.name = "Broomstick with lashed straw";
  const walnut = paint(0x824b2e, 0.68);
  const straw = [paint(0xe8a73d), paint(0xc57a35), paint(0xf5ce73)];
  const brass = new MeshStandardMaterial({ color: 0xd8a353, metalness: 0.26, roughness: 0.42 });
  tube(broom, walnut, 0.026, [
    point(0, 0, -0.58),
    point(0, 0.014, -0.12),
    point(0, 0.043, 0.48),
    point(0, 0.105, 0.72),
  ]);
  ellipse(broom, brass, 0, 0.104, 0.72, 0.031, 0.029, 0.026);
  for (let i = 0; i < 24; i++) {
    const a = i * 2.39996;
    const x = Math.cos(a),
      y = Math.sin(a);
    const extent = 0.078 + (i % 5) * 0.012;
    tube(broom, straw[i % 3] ?? walnut, 0.008, [
      point(x * 0.025, y * 0.025, -0.41),
      point(x * extent * 0.76, y * extent * 0.67 - 0.052, -0.66),
      point(x * extent, y * extent * 0.93 - 0.12, -0.91 - (i % 7) * 0.017),
    ]);
  }
  for (const z of [-0.49, -0.545]) {
    const collar = band(broom, brass, 0.044, 0.011);
    collar.position.z = z;
  }
  return broom;
}

export function makeScarf() {
  const root = new Group();
  root.name = "Crimson and gold flying scarf";
  const red = paint(0xab2131);
  const golden = paint(0xf2b848);
  const collar = band(root, red, 0.167, 0.034);
  collar.rotation.x = Math.PI / 2;
  collar.scale.set(1, 0.89, 1);
  const knot = ellipse(root, red, -0.13, -0.017, -0.103, 0.062, 0.043, 0.045);
  knot.rotation.z = -0.34;
  const tail = Array.from({ length: 10 }, (_, i) =>
    ellipse(root, i % 3 === 1 ? golden : red, 0, 0, 0, 0.046, 0.012, 0.047, 10),
  );
  return {
    root,
    flutter(seconds: number) {
      for (const [i, stripe] of tail.entries()) {
        const j = i + 1;
        const wave = Math.sin(seconds * 13 - j * 0.54);
        stripe.position.set(
          -0.14 - 0.024 * j + 0.018 * wave,
          -0.016 + 0.013 * j + wave * j * 0.009,
          -0.14 - j * 0.039,
        );
        stripe.rotation.set(wave * 0.3, 0.48, wave * 0.19);
      }
    },
  };
}

export function makeSnitch() {
  const root = new Group();
  root.name = "Golden Snitch";
  const gold = new MeshStandardMaterial({
    color: 0xffb825,
    metalness: 0.52,
    roughness: 0.26,
    emissive: 0xbf640d,
    emissiveIntensity: 0.28,
  });
  const feather = new MeshStandardMaterial({
    color: 0xfff0bf,
    metalness: 0.18,
    roughness: 0.31,
    emissive: 0x9b723a,
    emissiveIntensity: 0.2,
  });
  ellipse(root, gold, 0, 0, 0, 0.109, 0.104, 0.109, 26);
  for (const tilt of [-0.4, 0.4]) {
    const stripe = band(root, feather, 0.103, 0.007);
    stripe.rotation.set(tilt, 0.38, 0.15);
  }
  const wings = [-1, 1].map((side) => {
    const wing = new Group();
    wing.position.x = side * 0.084;
    for (let i = 0; i < 5; i++) {
      const quill = ellipse(
        wing,
        feather,
        side * (0.091 + i * 0.013),
        -0.014 * i,
        i * 0.003,
        0.118 - i * 0.006,
        0.017,
        0.011,
        12,
      );
      quill.rotation.z = side * (0.48 + i * 0.1);
    }
    root.add(wing);
    return { side, wing };
  });
  return {
    root,
    flap(seconds: number, cupped: number) {
      for (const { side, wing } of wings) {
        wing.rotation.y = side * (0.38 + 0.9 * Math.sin(47 * seconds)) * (1 - cupped);
        wing.rotation.z = side * (0.22 + 0.56 * Math.sin(47 * seconds) + cupped * 0.97);
      }
    },
  };
}
