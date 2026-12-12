/** Lit, world-space parade instruments and a rotating enamel double-sided placard. */
import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  TorusGeometry,
  type BufferGeometry,
  type Material,
} from "three";

export function paradeProps() {
  const geometries = new Set<BufferGeometry>();
  const paints = new Set<Material>();
  const textures = new Set<CanvasTexture>();
  function paint(color: number, metalness = 0) {
    const mat = new MeshStandardMaterial({ color, roughness: 0.39, metalness });
    paints.add(mat);
    return mat;
  }
  function piece(
    root: Group,
    geometry: BufferGeometry,
    material: Material,
    x: number,
    y: number,
    z: number,
  ) {
    geometries.add(geometry);
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    root.add(mesh);
    return mesh;
  }
  const gold = paint(0xf9b237, 0.45);
  const red = paint(0xa82637);
  const pine = paint(0x365654);
  const linen = paint(0xffe1a9);

  function boardFace(root: Group, title: string, note: string, flip: boolean) {
    const canvas = document.createElement("canvas");
    canvas.width = 768;
    canvas.height = 272;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Parade sign canvas unavailable");
    ctx.fillStyle = flip ? "#762a29" : "#1b4a32";
    ctx.fillRect(0, 0, 768, 272);
    ctx.strokeStyle = "#f5bd58";
    ctx.lineWidth = 7;
    ctx.strokeRect(13, 13, 742, 246);
    for (const x of [50, 718]) {
      ctx.beginPath();
      ctx.arc(x, 136, 9, 0, Math.PI * 2);
      ctx.fillStyle = "#f5bd58";
      ctx.fill();
    }
    ctx.textAlign = "center";
    ctx.fillStyle = "#fff0ca";
    ctx.font = "900 89px Georgia, serif";
    ctx.fillText(title, 384, 129, 642);
    ctx.fillStyle = "#ffdb8b";
    ctx.font = "700 46px system-ui, sans-serif";
    ctx.fillText(note, 384, 204, 642);
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    textures.add(map);
    const material = new MeshBasicMaterial({ map, toneMapped: false });
    paints.add(material);
    const face = piece(root, new PlaneGeometry(2.5, 0.885), material, 0, 0, flip ? -0.055 : 0.055);
    if (flip) face.rotation.y = Math.PI;
  }

  function sign(miss: string) {
    const root = new Group();
    const panel = new Group();
    panel.position.y = 1.32;
    root.add(panel);
    piece(panel, new BoxGeometry(2.58, 0.97, 0.105), gold, 0, 0, 0);
    boardFace(panel, "BULLSEYE!", "A PERFECT SHOT!", false);
    boardFace(panel, "JUST KIDDING", miss, true);
    for (const x of [-0.82, 0.82]) {
      piece(root, new CylinderGeometry(0.035, 0.045, 1.06, 10), pine, x, 0.52, 0);
      piece(root, new BoxGeometry(0.25, 0.085, 0.4), pine, x, 0.058, 0);
    }
    return { root, panel };
  }

  function flag() {
    const root = new Group();
    piece(root, new CylinderGeometry(0.023, 0.025, 1.05, 10), gold, 0, 0.33, 0);
    const cloth = new MeshStandardMaterial({ color: 0xc33143, side: DoubleSide, roughness: 0.8 });
    paints.add(cloth);
    const geometry = new PlaneGeometry(0.48, 0.27, 10, 4);
    const v = geometry.attributes.position;
    if (v) {
      for (let i = 0; i < v.count; i++) v.setZ(i, Math.sin((v.getX(i) + 0.24) * 19) * 0.04);
      geometry.computeVertexNormals();
    }
    piece(root, geometry, cloth, 0.24, 0.71, 0);
    const crest = piece(root, new TorusGeometry(0.066, 0.013, 8, 24), gold, 0.25, 0.71, 0.046);
    crest.scale.setScalar(0.95);
    return root;
  }

  function drum() {
    const root = new Group();
    piece(root, new CylinderGeometry(0.19, 0.19, 0.22, 22), red, 0, 0, 0);
    for (const y of [-0.114, 0.114]) {
      piece(root, new CylinderGeometry(0.19, 0.19, 0.012, 24), linen, 0, y, 0);
      piece(root, new TorusGeometry(0.19, 0.013, 6, 22), gold, 0, y, 0).rotation.x = Math.PI / 2;
    }
    for (let n = 0; n < 10; n++) {
      const a = (n * 2 * Math.PI) / 10;
      piece(
        root,
        new CylinderGeometry(0.008, 0.008, 0.216, 5),
        gold,
        0.191 * Math.sin(a),
        0,
        0.191 * Math.cos(a),
      );
    }
    return root;
  }

  function trumpet() {
    const root = new Group();
    const bell = piece(
      root,
      new CylinderGeometry(0.145, 0.037, 0.22, 18, 1, true),
      gold,
      0,
      0,
      0.225,
    );
    bell.rotation.x = Math.PI / 2;
    piece(root, new TorusGeometry(0.145, 0.011, 6, 24), gold, 0, 0, 0.337);
    piece(root, new CylinderGeometry(0.036, 0.024, 0.34, 12), gold, 0, 0, -0.05).rotation.x =
      Math.PI / 2;
    for (let i = 0; i < 3; i++) {
      piece(root, new CylinderGeometry(0.02, 0.02, 0.12, 10), gold, 0, 0.04, i * 0.06 - 0.12);
      piece(root, new CylinderGeometry(0.028, 0.028, 0.014, 10), gold, 0, 0.105, i * 0.06 - 0.12);
    }
    return root;
  }

  function target(root: Group, ocean: boolean) {
    if (ocean) {
      for (const side of [-1, 1])
        piece(root, new BoxGeometry(0.43, 0.26, 3.2), red, side * 2.31, -0.13, 0);
      for (let i = 0; i < 13; i++)
        piece(
          root,
          new BoxGeometry(4.95, 0.08, 0.215),
          i % 2 ? pine : paintWood,
          0,
          -0.034,
          i * 0.23 - 1.38,
        );
    }
    for (const [i, radius] of [0.83, 0.66, 0.48, 0.31, 0.15].entries())
      piece(
        root,
        new CylinderGeometry(radius, radius, 0.012, 48),
        i % 2 ? linen : red,
        0,
        0.012 + i * 0.009,
        0.61,
      );
  }
  const paintWood = paint(0x4d716b);

  return {
    sign,
    flag,
    drum,
    trumpet,
    target,
    paint,
    piece,
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of paints) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}
