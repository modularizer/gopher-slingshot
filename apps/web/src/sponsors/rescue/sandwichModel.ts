/** Parametric ciabatta sandwich with cloth-like deli folds and a fictional wax-paper sleeve. */
import {
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  SRGBColorSpace,
  SphereGeometry,
  type Material,
  Vector3,
} from "three";

function seeded(seed: number): () => number {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function surface(color: number, roughness = 0.62): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness, side: DoubleSide });
}

function meshGrid(
  rows: number,
  columns: number,
  sample: (u: number, v: number) => Vector3,
  tint?: (u: number, v: number) => Color,
): BufferGeometry {
  const points: number[] = [];
  const colors: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j <= columns; j++) {
      const u = i / rows;
      const v = j / columns;
      points.push(...sample(u, v).toArray());
      uv.push(u, v);
      if (tint) colors.push(...tint(u, v).toArray());
      if (i < rows && j < columns) {
        const a = i * (columns + 1) + j;
        const b = a + columns + 1;
        indices.push(a, b, b + 1, a, b + 1, a + 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  if (tint) geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const gold = new Color(0xc7772f);
const tan = new Color(0xeabd77);
const light = new Color(0xf8dea8);
const crust = new Color(0x8d4222);

function bakeryRipple(x: number, theta: number): number {
  return (
    Math.sin(x * 28 + theta * 3) * Math.sin(theta * 8 - x * 11) * 0.0038 +
    Math.cos(x * 13 - theta * 4.7) * 0.0035
  );
}

function loafCenter(u: number, v: number, upper: boolean): Vector3 {
  const theta = v * Math.PI * 2;
  const crown = Math.max(0, Math.sin(theta));
  const x = (u - 0.5) * 1.12;
  const radius = Math.sin(u * Math.PI) ** 0.43;
  const ruffle = bakeryRipple(x, theta) * radius;
  const slash = upper
    ? [0.29, 0.52, 0.73].reduce((depth, center) => {
        const seam = u - center - Math.cos(theta) * 0.062;
        return depth + 0.016 * Math.exp(-630 * seam ** 2) * crown ** 2;
      }, 0)
    : 0;
  const y = upper
    ? 0.152 + radius * (Math.sin(theta) * (Math.sin(theta) > 0 ? 0.152 : 0.041)) - slash
    : -0.125 + radius * (Math.sin(theta) * (Math.sin(theta) > 0 ? 0.035 : 0.096));
  return new Vector3(x, y + ruffle, (0.262 + ruffle) * Math.cos(theta) * radius);
}
function crustTint(u: number, v: number, upper: boolean): Color {
  const theta = v * Math.PI * 2;
  const raised = Math.max(0, Math.sin(theta));
  const heat = 0.42 + 0.29 * Math.sin(u * 14 + theta * 1.8) + 0.09 * Math.sin(u * 57 - theta * 5);
  if (upper && Math.sin(theta) < -0.34) return tan.clone().lerp(light, -Math.sin(theta));
  const grilled = gold.clone().lerp(crust, Math.max(0, heat) * (0.22 + 0.43 * raised));
  const split = upper
    ? Math.max(
        ...[0.29, 0.52, 0.73].map(
          (center) => Math.exp(-540 * (u - center - Math.cos(theta) * 0.062) ** 2) * raised ** 3,
        ),
      )
    : 0;
  return grilled.lerp(light, Math.min(0.83, split * 0.86));
}
function bread(): Group {
  const group = new Group();
  const shell = new MeshStandardMaterial({ vertexColors: true, roughness: 0.76, side: DoubleSide });
  for (const upper of [true, false]) {
    const geom = meshGrid(
      52,
      32,
      (u, v) => loafCenter(u, v, upper),
      (u, v) => crustTint(u, v, upper),
    );
    group.add(new Mesh(geom, shell));
  }
  const random = seeded(612);
  const sesame = new InstancedMesh(new SphereGeometry(1, 7, 5), surface(0xffda8c, 0.8), 76);
  const pose = new Object3D();
  const tint = new Color();
  const normal = new Vector3();
  const up = new Vector3(0, 1, 0);
  for (let i = 0; i < sesame.count; i++) {
    const u = 0.1 + random() * 0.8;
    const v = 0.048 + random() * 0.404;
    const size = 0.0037 + random() * 0.006;
    pose.position.copy(loafCenter(u, v, true));
    normal.set((u - 0.5) * 0.28, Math.sin(v * Math.PI * 2), Math.cos(v * Math.PI * 2));
    pose.position.addScaledVector(normal, 0.003);
    pose.quaternion.setFromUnitVectors(up, normal.normalize());
    pose.rotateY(random() * Math.PI);
    pose.scale.set(size * 1.65, size * 0.47, size * 0.7);
    pose.updateMatrix();
    sesame.setMatrixAt(i, pose.matrix);
    sesame.setColorAt(i, tint.set(0xce934d).lerp(light, random() * 0.9));
  }
  group.add(sesame);
  return group;
}

function leaf(facing: number, index: number): Mesh {
  const green = new Color(0x367128);
  const edge = new Color(0x96bf3d);
  const vein = new Color(0xc8c46f);
  const tint = (u: number, v: number): Color => {
    const distance = Math.abs(v - 0.5);
    return green
      .clone()
      .lerp(edge, Math.min(1, u ** 2 + 0.19 * Math.sin(v * 46 + index)))
      .lerp(vein, Math.max(0, 1 - distance * 24) * 0.38);
  };
  const shape = (u: number, v: number): Vector3 => {
    const a = (v - 0.5) * 2.45;
    const wave = 0.016 * Math.sin(v * 37 + index) + 0.009 * Math.sin(v * 83 - index);
    const ribs = u * 0.034 * Math.abs(Math.cos(v * 15 + 0.1));
    return new Vector3(
      Math.sin(a) * u * 0.22 + (index - 2) * 0.21,
      -0.055 + (wave + ribs) * u + 0.022 * u ** 3,
      (Math.cos(a) * u * (0.304 + wave * 0.6) + 0.021) * facing,
    );
  };
  return new Mesh(
    meshGrid(5, 27, shape, tint),
    new MeshStandardMaterial({
      vertexColors: true,
      side: DoubleSide,
      roughness: 0.49,
    }),
  );
}

function fillings(): Group {
  const group = new Group();
  for (const side of [-1, 1]) for (let i = 0; i < 5; i++) group.add(leaf(side, i));
  const tomato = surface(0xc63225, 0.38);
  const flesh = surface(0xf0523c, 0.32);
  const seeds = surface(0xf4a548, 0.48);
  const slice = new CylinderGeometry(0.147, 0.141, 0.034, 22);
  const inner = new CylinderGeometry(0.126, 0.126, 0.005, 22);
  const jelly = new SphereGeometry(1, 8, 5);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.225;
    const z = i % 2 ? 0.127 : 0.106;
    const disk = new Group();
    disk.position.set(x, -0.001, z);
    disk.rotation.set(-0.09 + i * 0.07, 0.19 + i * 0.9, -0.04);
    const rim = new Mesh(slice, tomato);
    const core = new Mesh(inner, flesh);
    core.position.y = 0.018;
    disk.add(rim, core);
    for (let j = 0; j < 7; j++) {
      const seed = new Mesh(jelly, seeds);
      const a = (j / 7) * Math.PI * 2;
      seed.position.set(0.091 * Math.sin(a), 0.024, 0.091 * Math.cos(a));
      seed.rotation.y = a;
      seed.scale.set(0.009, 0.00218, 0.0156);
      disk.add(seed);
    }
    group.add(disk);
  }

  const outerHam = new Color(0xcb736e);
  const innerHam = new Color(0xf0a994);
  for (let i = 0; i < 4; i++) {
    const ribbon = meshGrid(
      27,
      8,
      (u, v) =>
        new Vector3(
          (u - 0.5) * 0.44 + (i - 1.5) * 0.224,
          0.047 + 0.024 * Math.sin(u * 13 + i + v * 3) + 0.012 * Math.sin(u * 28 - v * 5),
          (v - 0.5) * (0.49 + 0.035 * Math.sin(u * 10 + i)) + Math.sin(u * 13) * 0.017,
        ),
      (u, v) =>
        innerHam
          .clone()
          .lerp(outerHam, 0.29 + 0.6 * (v - 0.5) ** 2 + 0.12 * Math.sin(u * 37 + v * 30)),
    );
    group.add(
      new Mesh(
        ribbon,
        new MeshStandardMaterial({ vertexColors: true, roughness: 0.53, side: DoubleSide }),
      ),
    );
  }
  for (let i = 0; i < 3; i++) {
    const cheddar = meshGrid(
      15,
      8,
      (u, v) =>
        new Vector3(
          (u - 0.5) * 0.35 + (i - 1) * 0.263 - 0.06 * (v - 0.5),
          0.092 + 0.009 * Math.sin(u * 13 + v * 7 + i) - 0.032 * (Math.abs(v - 0.5) * 2) ** 5,
          (v - 0.5) * (0.455 + 0.006 * Math.cos(u * 28)),
        ),
    );
    group.add(new Mesh(cheddar, surface(0xffc95f, 0.43)));
  }
  return group;
}

/** In-world, fictional band artwork. Texture is generated once and never fetches a network logo. */
function sleevePrint(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = 310;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#f8e7ba";
    ctx.fillRect(0, 0, 720, 310);
    ctx.fillStyle = "#156b68";
    ctx.fillRect(0, 0, 720, 22);
    ctx.fillRect(0, 247, 720, 63);
    ctx.fillStyle = "#e07546";
    ctx.fillRect(0, 26, 720, 8);
    ctx.fillRect(0, 237, 720, 7);
    ctx.textAlign = "center";
    ctx.fillStyle = "#093c42";
    ctx.font = "bold 89px Georgia";
    ctx.fillText("SUB AQUATIC", 360, 143, 654);
    ctx.font = "700 25px sans-serif";
    ctx.letterSpacing = "4px";
    ctx.fillText("HARBOR DELICATESSEN", 360, 203);
    ctx.fillStyle = "#ffeba9";
    ctx.font = "700 22px sans-serif";
    ctx.fillText("AIR-DROPPED FRESH", 360, 287);
    const noise = seeded(818);
    for (let i = 0; i < 4300; i++) {
      ctx.fillStyle = i % 2 ? "rgba(187,132,79,0.085)" : "rgba(255,250,216,0.09)";
      ctx.fillRect(noise() * 720, noise() * 310, 1 + noise() * 5, 1 + noise() * 2);
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function wrapper(): Group {
  const group = new Group();
  const paper = surface(0xeed9ad, 0.86);
  const lining = surface(0xf8edcf, 0.88);
  const wrap = meshGrid(24, 14, (u, v) => {
    const x = (u - 0.5) * 1.04;
    const edge = Math.abs(v - 0.5) * 2;
    const fold = Math.sin(u * 47 + v * 19) * 0.012 + Math.cos(u * 24 - v * 8.5) * 0.019;
    return new Vector3(
      x,
      -0.226 + edge ** 3 * 0.084 + fold * edge ** 2,
      (v - 0.5) * 0.85 + edge ** 4 * fold,
    );
  });
  group.add(new Mesh(wrap, paper));
  for (const sign of [-1, 1]) {
    const ear = meshGrid(
      19,
      8,
      (u, v) =>
        new Vector3(
          sign * (0.43 + 0.1 * v + 0.025 * Math.sin(u * 37 + v * 3) * v),
          -0.202 + 0.1 * v + 0.04 * v * Math.cos(u * 8),
          (u - 0.5) * 0.72 * (1 - v * 0.26),
        ),
    );
    group.add(new Mesh(ear, lining));
  }
  const front = new Mesh(
    new PlaneGeometry(0.77, 0.19),
    new MeshStandardMaterial({
      map: sleevePrint(),
      side: DoubleSide,
      color: 0xfff2d4,
      roughness: 0.77,
    }),
  );
  front.position.set(0, -0.154, 0.342);
  front.rotation.x = -0.13;
  group.add(front);
  return group;
}

export function makeSandwich(): Group {
  const sandwich = new Group();
  sandwich.name = "SUB AQUATIC toasted ciabatta, tomato, garden lettuce, ham and wax paper";
  sandwich.add(wrapper(), bread(), fillings());
  return sandwich;
}

function isMesh(node: unknown): node is Mesh {
  return node instanceof Mesh;
}

export function disposeSandwich(group: Group): void {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  group.traverse((node) => {
    if (!isMesh(node)) return;
    geometries.add(node.geometry);
    if (Array.isArray(node.material)) {
      for (const material of node.material) materials.add(material);
    } else if (node.material instanceof MeshStandardMaterial) {
      node.material.map?.dispose();
      materials.add(node.material);
    }
  });
  geometries.forEach((item) => {
    item.dispose();
  });
  materials.forEach((item) => {
    item.dispose();
  });
  group.removeFromParent();
}
