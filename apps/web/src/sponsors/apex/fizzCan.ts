/** Recessed aluminum beverage can, hinge-opening tab, and original Acorn Fizz wrap art. */
import {
  CanvasTexture,
  CircleGeometry,
  CylinderGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  type Material,
} from "three";

function printFizz(): CanvasTexture {
  const art = document.createElement("canvas");
  art.width = 1024;
  art.height = 464;
  const c = art.getContext("2d");
  if (!c) throw new Error("Acorn Fizz label requires canvas");
  const stock = c.createLinearGradient(0, 0, 1024, 320);
  stock.addColorStop(0, "#063b41");
  stock.addColorStop(0.3, "#007371");
  stock.addColorStop(0.55, "#01988d");
  stock.addColorStop(0.76, "#0c6465");
  stock.addColorStop(1, "#063b41");
  c.fillStyle = stock;
  c.fillRect(0, 0, 1024, 464);
  c.strokeStyle = "#8de1a8";
  c.lineWidth = 3;
  for (let i = 0; i < 42; i++) {
    const x = (37 + i * 97) % 1024,
      y = (11 + i * 173) % 462;
    c.globalAlpha = 0.14 + (i % 4) * 0.049;
    c.beginPath();
    c.ellipse(x, y, 6 + (i % 11), 6 + (i % 11), 0, 0, Math.PI * 2);
    c.stroke();
  }
  c.globalAlpha = 1;
  for (const y of [17, 430]) {
    c.fillStyle = "#e8a945";
    c.fillRect(0, y, 1024, 12);
    c.fillStyle = "#ffdf8c";
    c.fillRect(0, y + 2, 1024, 2);
  }
  printCockade(c);
  return new CanvasTexture(art);
}

function printCockade(c: CanvasRenderingContext2D): void {
  const x = 512;
  c.fillStyle = "#075958";
  c.beginPath();
  c.ellipse(x, 228, 194, 177, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = "#f5c55e";
  c.lineWidth = 7;
  c.stroke();
  c.fillStyle = "#ffc36a";
  c.beginPath();
  c.ellipse(x, 130, 31, 41, -0.41, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#61411f";
  c.beginPath();
  c.ellipse(x - 9, 107, 36, 15, -0.41, 0, Math.PI * 2);
  c.fill();
  c.textAlign = "center";
  c.fillStyle = "#fff3c7";
  c.font = "900 92px Georgia, serif";
  c.fillText("ACORN", x, 246);
  c.font = "900 108px Georgia, serif";
  c.fillText("FIZZ", x, 336);
  c.fillStyle = "#f5c55e";
  c.font = "900 21px sans-serif";
  c.fillText("EXTRA LIFT", x, 374);
  c.fillStyle = "#f5e8b9";
  c.font = "700 25px sans-serif";
  c.fillText("T O A S T E D  A C O R N", 120, 196);
  c.font = "500 22px sans-serif";
  c.fillText("Open carefully.", 905, 238);
}

const radius = 0.073;
const half = 0.119;

function lathe(points: readonly (readonly [number, number])[]): LatheGeometry {
  return new LatheGeometry(
    points.map(([r, y]) => new Vector2(r, y)),
    64,
  );
}

function ring(r: number, thickness: number, y: number, metal: Material): Mesh {
  const bead = new Mesh(new TorusGeometry(r, thickness, 10, 64), metal);
  bead.rotation.x = -Math.PI * 0.5;
  bead.position.y = y;
  return bead;
}

function opener(metal: Material) {
  const root = new Group();
  root.position.y = half + 0.01;
  const pull = new Shape();
  pull.moveTo(-0.018, -0.017);
  pull.quadraticCurveTo(-0.024, 0.007, -0.016, 0.03);
  pull.quadraticCurveTo(0, 0.042, 0.016, 0.03);
  pull.quadraticCurveTo(0.024, 0.007, 0.018, -0.017);
  pull.quadraticCurveTo(0, -0.031, -0.018, -0.017);
  const hole = new Shape();
  hole.absellipse(0, 0.012, 0.0106, 0.013, 0, Math.PI * 2, true, 0);
  pull.holes.push(hole);
  const plate = new Mesh(new ShapeGeometry(pull, 22), metal);
  plate.rotation.x = -Math.PI / 2;
  plate.position.z = -0.004;
  const rivet = new Mesh(new CylinderGeometry(0.006, 0.006, 0.005, 20), metal);
  return { root, plate, rivet };
}

export function createFizzCan() {
  const root = new Group();
  root.name = "Acorn Fizz · soda can";
  const body = new Group();
  // Spin the lathe wrap so the label is centered toward the normally forward +Z view.
  body.rotation.y = -Math.PI;
  root.add(body);
  const print = printFizz();
  print.colorSpace = SRGBColorSpace;
  print.anisotropy = 8;
  const painted = new MeshPhysicalMaterial({
    map: print,
    metalness: 0.17,
    roughness: 0.32,
    clearcoat: 0.6,
    clearcoatRoughness: 0.24,
  });
  const aluminum = new MeshPhysicalMaterial({
    color: "#e4f0ef",
    metalness: 0.58,
    roughness: 0.28,
    clearcoat: 0.38,
    clearcoatRoughness: 0.24,
  });
  const embossed = new MeshStandardMaterial({ color: "#768d92", metalness: 0.25, roughness: 0.45 });
  const aperture = new MeshStandardMaterial({ color: "#15281c", roughness: 0.5 });
  const cylinder = new Mesh(
    lathe([
      [0.058, -half + 0.014],
      [0.067, -half + 0.014],
      [radius, -half + 0.023],
      [radius, half - 0.031],
      [0.072, half - 0.019],
      [0.067, half - 0.014],
      [0.059, half - 0.012],
    ]),
    painted,
  );
  body.add(cylinder);
  const foot = new Mesh(
    lathe([
      [0.001, -half + 0.009],
      [0.028, -half + 0.014],
      [0.045, -half + 0.009],
      [0.051, -half],
      [0.059, -half],
      [0.061, -half + 0.004],
      [0.067, -half + 0.014],
    ]),
    aluminum,
  );
  const collar = new Mesh(
    lathe([
      [0.059, half - 0.013],
      [0.06, half - 0.006],
      [0.061, half - 0.003],
      [0.0605, half + 0.002],
      [0.0575, half + 0.004],
      [0.055, half + 0.001],
      [0.053, half - 0.003],
      [0.047, half - 0.004],
      [0.0001, half - 0.004],
    ]),
    aluminum,
  );
  const inlet = new Mesh(new CircleGeometry(0.018, 32), aperture);
  inlet.scale.y = 0.73;
  inlet.rotation.x = -Math.PI / 2;
  inlet.position.set(0, half - 0.003, 0.029);
  const score = ring(0.0175, 0.0015, half - 0.002, embossed);
  score.scale.y = 0.73;
  score.position.z = 0.029;
  const { root: hinge, plate, rivet } = opener(aluminum);
  hinge.add(plate, rivet);
  root.add(foot, collar, inlet, score, hinge, ring(0.059, 0.0018, half + 0.004, aluminum));
  const jetMouth = new Group();
  jetMouth.position.set(0, half - 0.001, 0.029);
  root.add(jetMouth);
  return {
    root,
    jetMouth,
    crack(open: number): void {
      inlet.visible = open > 0.08;
      hinge.rotation.x = -open * 0.96;
      plate.position.y = open * 0.006;
    },
    dispose(): void {
      root.removeFromParent();
      root.traverse((node) => {
        if (node instanceof Mesh) {
          const mesh = node as Mesh;
          mesh.geometry.dispose();
        }
      });
      [print, painted, aluminum, embossed, aperture].forEach((asset) => {
        asset.dispose();
      });
    },
  };
}
