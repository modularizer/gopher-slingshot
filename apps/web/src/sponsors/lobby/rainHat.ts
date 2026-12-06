/** Soft canvas rain hat with spring ribs, stitched seams, and a fictional Dry Dirt badge. */
import {
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
} from "three";

const panels = 7;
const angular = panels * 12;
const radial = 12;
const teal = new Color(0x277676);
const tan = new Color(0xbf935b);
const ochre = new Color(0xf5bb66);

function material(color: number, roughness = 0.66, metalness = 0): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness, metalness });
}

function surface(r: number, angle: number, spread: number, invert: number): Vector3 {
  const w = Math.pow(Math.abs(Math.sin((panels * angle) / 2)), 2);
  const radius = (0.023 + spread * 0.38) * r * (1 - 0.073 * r * w);
  const canopy = 0.081 * (1 - Math.pow(r, 2.1));
  const cup = (0.23 * invert - 0.046) * r * r;
  const crumple = 0.03 * (1 - spread) * Math.sin(3 * angle + 8 * r);
  return new Vector3(
    Math.cos(angle) * radius,
    canopy + cup - spread * 0.022 * w * r + crumple * r,
    Math.sin(angle) * radius,
  );
}

function fabric(): BufferGeometry {
  const geometry = new BufferGeometry();
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (let j = 0; j <= radial; j++) {
    for (let k = 0; k <= angular; k++) {
      const t = j / radial;
      const a = (k * Math.PI * 2) / angular;
      const p = surface(t, a, 1, 0);
      positions.push(p.x, p.y, p.z);
      const hue = t > 0.89 ? ochre : Math.floor(k / 12) % 3 === 1 ? tan : teal;
      colors.push(hue.r, hue.g, hue.b);
      const i = j * (angular + 1) + k;
      if (j && k) indices.push(i, i - 1, i - angular - 2, i, i - angular - 2, i - angular - 1);
    }
  }
  geometry.setIndex(indices);
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function badge(): Mesh {
  const paper = document.createElement("canvas");
  paper.width = 256;
  paper.height = 128;
  const ink = paper.getContext("2d");
  if (!ink) throw new Error("Dry Dirt badge needs 2D canvas");
  ink.beginPath();
  ink.roundRect(10, 10, 236, 108, 21);
  ink.fillStyle = "#3b2e28";
  ink.fill();
  ink.lineWidth = 5;
  ink.strokeStyle = "#f4c47a";
  ink.stroke();
  ink.fillStyle = "#f8d592";
  ink.font = "900 52px sans-serif";
  ink.textAlign = "center";
  ink.fillText("DRY DIRT", 128, 65);
  ink.font = "bold 23px sans-serif";
  ink.fillText("ORIGINAL RAIN HAT", 128, 96);
  const tex = new CanvasTexture(paper);
  tex.colorSpace = SRGBColorSpace;
  return new Mesh(
    new PlaneGeometry(0.155, 0.0775),
    new MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.82 }),
  );
}

/** One crown and sewn-up ribs that physically fold and turn inside out with the canopy. */
export function buildRainHat() {
  const root = new Group();
  const seam = material(0xe3b170, 0.57);
  const cloth = fabric();
  const shell = new Mesh(
    cloth,
    new MeshStandardMaterial({
      vertexColors: true,
      side: DoubleSide,
      roughness: 0.76,
    }),
  );
  const dome = new Mesh(new SphereGeometry(1, 18, 14), material(0x25444f));
  dome.scale.set(0.157, 0.1, 0.137);
  dome.position.y = -0.035;
  root.add(dome, shell);
  const patch = badge();
  patch.position.set(0, -0.017, 0.135);
  patch.rotation.x = -0.12;
  root.add(patch);
  const ribs = Array.from({ length: panels }, (_, i) => {
    const mesh = new Mesh(new BufferGeometry(), seam);
    const endpoint = new Mesh(new SphereGeometry(0.007, 10, 8), material(0xcc995b, 0.55, 0.24));
    root.add(mesh, endpoint);
    return { angle: (i * Math.PI * 2) / panels, mesh, endpoint };
  });
  let priorSpread = -1;
  let priorInvert = -1;
  function reef(spread: number, invert: number): void {
    if (Math.abs(priorSpread - spread) < 0.006 && Math.abs(priorInvert - invert) < 0.006) return;
    priorSpread = spread;
    priorInvert = invert;
    const position = cloth.getAttribute("position");
    for (let j = 0; j <= radial; j++) {
      for (let k = 0; k <= angular; k++) {
        const point = surface(j / radial, (k * Math.PI * 2) / angular, spread, invert);
        position.setXYZ(j * (angular + 1) + k, point.x, point.y, point.z);
      }
    }
    position.needsUpdate = true;
    cloth.computeVertexNormals();
    cloth.computeBoundingSphere();
    for (const { angle, mesh, endpoint } of ribs) {
      const points = Array.from({ length: 6 }, (_, i) => {
        const point = surface(i / 5, angle, spread, invert);
        point.y -= 0.002;
        return point;
      });
      endpoint.position.copy(points[5] ?? new Vector3());
      mesh.geometry.dispose();
      mesh.geometry = new TubeGeometry(new CatmullRomCurve3(points), 13, 0.0023, 5);
    }
  }
  reef(0.44, 0);
  return { root, reef };
}
