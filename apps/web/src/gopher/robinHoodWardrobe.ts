/** Elfin felt hat, cut-and-sewn woodland layers, and practical leather for the Classic rig. */
import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type Material,
} from "three";

type xyz = readonly [number, number, number];
type ColorMap = {
  forest: MeshStandardMaterial;
  moss: MeshStandardMaterial;
  olive: MeshStandardMaterial;
  leather: MeshStandardMaterial;
  edge: MeshStandardMaterial;
  brass: MeshStandardMaterial;
  cord: MeshStandardMaterial;
};

function cloth(color: number, map: CanvasTexture, metalness = 0, roughness = 0.93) {
  return new MeshStandardMaterial({ color, map, metalness, roughness, side: DoubleSide });
}

function weave() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Robin Hood's costume needs the cloth texture");
  ctx.fillStyle = "#efefe3";
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 3) {
    for (let x = y % 2; x < 64; x += 3) {
      const shade = 215 + ((x * 37 + y * 29 + x * y * 13) % 40);
      ctx.fillStyle = `rgb(${shade.toString()} ${shade.toString()} ${(shade - 5).toString()})`;
      ctx.fillRect(x, y, 2, 1);
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function part(root: Group, geometry: BufferGeometry, color: Material, point: xyz = [0, 0, 0]) {
  const mesh = new Mesh(geometry, color);
  mesh.position.set(...point);
  root.add(mesh);
  return mesh;
}

function path(root: Group, points: readonly xyz[], thickness: number, color: Material) {
  const curve = new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, z)));
  return part(root, new TubeGeometry(curve, 28, thickness, 6, false), color);
}

function fabricGeometry(section: (around: number, down: number) => xyz, wraps = true) {
  const n = 40;
  const rows = 12;
  const verts: number[] = [];
  const uv: number[] = [];
  const triangles: number[] = [];
  for (let row = 0; row <= rows; row++) {
    for (let j = 0; j <= n; j++) {
      verts.push(...section((j / n) * (wraps ? Math.PI * 2 : Math.PI), row / rows));
      uv.push(j / n, row / rows);
      if (j === n || row === rows) continue;
      const a = row * (n + 1) + j;
      const b = a + n + 1;
      triangles.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(verts, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  return geometry;
}

function jacket(root: Group, palette: ColorMap) {
  const fit = [
    [0.252, 0.15],
    [0.28, 0.188],
    [0.282, 0.255],
    [0.274, 0.309],
    [0.292, 0.393],
    [0.295, 0.469],
    [0.275, 0.528],
    [0.234, 0.572],
    [0.169, 0.606],
  ];
  const line = fit.map(([r = 0, y = 0]) => new Vector2(r, y));
  const tunic = part(root, new LatheGeometry(line, 40), palette.forest, [0, 0, -0.009]);
  tunic.scale.z = 0.87;
  const seam = part(root, new TorusGeometry(0.27, 0.011, 8, 48), palette.olive, [0, 0.177, -0.009]);
  seam.rotation.x = Math.PI / 2;
  seam.scale.y = 0.87;
  part(root, new SphereGeometry(1, 20, 10), palette.edge, [0, 0.536, 0.227]).scale.set(
    0.06,
    0.075,
    0.014,
  );
  for (let i = 0; i < 3; i++) {
    const y = 0.568 - i * 0.022;
    path(
      root,
      [
        [-0.029, y, 0.234],
        [0, y - 0.008, 0.245],
        [0.03, y + 0.005, 0.234],
      ],
      0.004,
      palette.cord,
    );
  }

  const cape = fabricGeometry((a, t) => {
    const angle = a + Math.PI / 2;
    const wave = Math.cos(a * 6) * 0.021 * t;
    return [
      Math.sin(angle) * (0.238 + t * 0.067 + wave),
      0.566 - t * (0.325 + Math.sin(a) * 0.061) + 0.035 * Math.abs(Math.cos(a)),
      Math.cos(a) * 0.006 - Math.sin(a) * (0.195 + t * 0.09 + wave) - 0.052,
    ];
  }, false);
  part(root, cape, palette.moss);

  const collar = fabricGeometry((a, t) => [
    Math.sin(a) * (0.177 + t * 0.086),
    0.603 - t * 0.069 - t * 0.014 * Math.cos(a),
    Math.cos(a) * (0.177 + t * 0.07) - 0.012,
  ]);
  part(root, collar, palette.moss);
  const clasp = part(
    root,
    new TorusGeometry(0.024, 0.006, 8, 16),
    palette.brass,
    [-0.124, 0.529, 0.226],
  );
  clasp.rotation.y = -0.25;
}

function harness(root: Group, palette: ColorMap) {
  const belt = part(
    root,
    new CylinderGeometry(0.292, 0.287, 0.048, 40, 1, true),
    palette.leather,
    [0, 0.335, -0.009],
  );
  belt.scale.z = 0.9;
  for (const edge of [0.314, 0.357]) {
    const piping = part(root, new TorusGeometry(0.292, 0.0035, 6, 48), palette.cord, [
      0,
      edge,
      -0.009,
    ]);
    piping.rotation.x = Math.PI / 2;
    piping.scale.y = 0.9;
  }
  const stripe: readonly xyz[] = [
    [-0.199, 0.592, 0.139],
    [-0.16, 0.515, 0.234],
    [-0.062, 0.434, 0.259],
    [0.065, 0.366, 0.253],
    [0.205, 0.312, 0.195],
  ];
  const cut = new CatmullRomCurve3(stripe.map(([x, y, z]) => new Vector3(x, y, z)));
  const leather = fabricGeometry((a, down) => {
    const coordinate = (a / (Math.PI * 2)) * 0.053 - 0.0265;
    const pick = cut.getPoint(down);
    return [pick.x + coordinate * 0.73, pick.y + coordinate * 0.68, pick.z];
  });
  part(root, leather, palette.leather);
  for (const side of [-1, 1]) {
    path(
      root,
      stripe.map(([x, y, z]) => [x + side * 0.017, y + side * 0.015, z + 0.002]),
      0.0027,
      palette.cord,
    );
  }
  for (const x of [-0.053, 0.02])
    part(root, new BoxGeometry(0.007, 0.042, 0.012), palette.brass, [x, 0.337, 0.269]);
  for (const y of [0.317, 0.357])
    part(root, new BoxGeometry(0.076, 0.007, 0.012), palette.brass, [-0.016, y, 0.269]);
  part(root, new BoxGeometry(0.045, 0.004, 0.014), palette.brass, [-0.015, 0.337, 0.27]);

  for (const side of [-1, 1]) {
    const boot = part(root, new SphereGeometry(1, 20, 12), palette.leather, [
      side * 0.142,
      0.041,
      0.101,
    ]);
    boot.scale.set(0.08, 0.046, 0.115);
    const heel = part(root, new SphereGeometry(1, 16, 10), palette.edge, [
      side * 0.142,
      0.018,
      0.101,
    ]);
    heel.scale.set(0.083, 0.022, 0.117);
    const tongue = part(root, new SphereGeometry(1, 16, 10), palette.leather, [
      side * 0.148,
      0.087,
      0.049,
    ]);
    tongue.scale.set(0.068, 0.061, 0.068);
  }
}

function hoodHat(hat: Group, palette: ColorMap, map: CanvasTexture) {
  const crown = fabricGeometry((a, t) => {
    const radius = (1 - t) ** 0.63;
    const fold = 1 + 0.048 * Math.cos(3 * a + 3 * t);
    return [
      Math.cos(a) * radius * 0.246 * fold - t * t * 0.131,
      0.015 + 0.221 * t + 0.024 * Math.sin(a) * (1 - t),
      Math.sin(a) * radius * 0.197 * fold - t * t * 0.119,
    ];
  });
  part(hat, crown, palette.forest);
  const brim = fabricGeometry((a, t) => [
    Math.cos(a) * (0.211 + 0.067 * t),
    0.013 + t * (0.028 - 0.045 * Math.sin(a) + 0.012 * Math.sin(a * 2)),
    Math.sin(a) * (0.174 + 0.055 * t),
  ]);
  part(hat, brim, palette.moss);
  const band = part(hat, new TorusGeometry(0.23, 0.009, 8, 40), palette.leather, [0, 0.035, 0]);
  band.rotation.x = Math.PI / 2;
  band.scale.y = 0.81;
  const wine = cloth(0x8a252a, map);
  const red = cloth(0xd34741, map);
  const feather = new Group();
  feather.position.set(0.175, 0.056, 0.06);
  feather.rotation.set(-0.17, -0.13, -0.55);
  for (const sign of [-1, 1]) {
    const vane = fabricGeometry((a, t) => {
      const width = Math.sin(Math.PI * t) ** 0.79 * (sign === 1 ? 0.048 : 0.068);
      const side = a / Math.PI;
      return [
        0.047 * t * t + sign * side * width,
        t * 0.307 - side * 0.029 * Math.sin(t * 2.7),
        (0.015 + 0.009 * Math.sin(t * 66)) * side * Math.sin(t * Math.PI),
      ];
    }, false);
    part(feather, vane, sign === -1 ? wine : red);
  }
  path(
    feather,
    [
      [0, 0, 0.003],
      [0.008, 0.12, 0.004],
      [0.032, 0.234, 0.006],
      [0.047, 0.307, 0.003],
    ],
    0.0036,
    palette.brass,
  );
  part(hat, new SphereGeometry(0.023, 12, 8), palette.brass, [0.181, 0.058, 0.065]).scale.z = 0.4;
  hat.add(feather);
}

/** Outfit pieces use normalized Classic model coordinates, not a separate character mesh. */
export function robinHoodWardrobe() {
  const hat = new Group();
  const costume = new Group();
  const linen = weave();
  const palette: ColorMap = {
    forest: cloth(0x315d36, linen),
    moss: cloth(0x557843, linen),
    olive: cloth(0xa1a65d, linen),
    leather: cloth(0x583423, linen, 0.04, 0.63),
    edge: cloth(0x251f19, linen),
    brass: cloth(0xe2b664, linen, 0.59, 0.42),
    cord: cloth(0xc4a16e, linen),
  };
  jacket(costume, palette);
  harness(costume, palette);
  hoodHat(hat, palette, linen);
  return { costume, hat };
}
