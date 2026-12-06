/** A soft, quilted prop: curved fabric panels meeting at a contrasting inset seam. */
import {
  CatmullRomCurve3,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  TubeGeometry,
  Vector3,
} from "three";

const width = 0.365;
const height = 0.285;

function outline(x: number, y: number): Vector3 {
  return new Vector3(
    width * x * (1 - 0.11 * Math.abs(y) ** 12),
    height * y * (1 - 0.13 * Math.abs(x) ** 12),
    0,
  );
}

function edge(pointsPerSide: number): Vector3[] {
  return Array.from({ length: pointsPerSide }, (_, i) => (i / pointsPerSide) * 2 - 1)
    .flatMap((value) => [
      outline(value, -1),
      outline(1, value),
      outline(-value, 1),
      outline(-1, -value),
    ])
    .sort((a, b) => Math.atan2(a.y, a.x) - Math.atan2(b.y, b.x));
}

function fabricPanel(): PlaneGeometry {
  const surface = new PlaneGeometry(2, 2, 28, 24);
  const position = surface.attributes.position;
  if (!position) return surface;
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i);
    const v = position.getY(i);
    const p = outline(u, v);
    const dome = Math.max(0, (1 - u ** 2) * (1 - v ** 2)) ** 0.62;
    const gathers = 0.009 * dome * Math.sin(21 * u + 5 * v) * Math.sin(18 * v) * Math.abs(u) ** 2;
    position.setXYZ(i, p.x, p.y, 0.126 * dome + gathers);
  }
  surface.computeVertexNormals();
  return surface;
}

/** Attach a puffy, readable silhouette, without introducing textures or branded marks. */
export function pillowMesh() {
  const root = new Group();
  root.name = "Oversized quilted podium pillow";
  const surface = fabricPanel();
  const stitching = new MeshStandardMaterial({ color: 0x696088, roughness: 0.8 });
  const thread = new MeshStandardMaterial({ color: 0xaf9bc2, roughness: 0.86 });
  const fabric = new MeshStandardMaterial({ color: 0xe0cdec, roughness: 0.87 });
  const face = new Mesh(surface, fabric);
  const back = new Mesh(surface, fabric);
  back.rotation.y = Math.PI;
  const seam = new TubeGeometry(new CatmullRomCurve3(edge(12), true), 68, 0.011, 6, true);
  const edgeMesh = new Mesh(seam, stitching);
  const stitch = new PlaneGeometry(0.012, 0.004);
  for (let at = -4; at <= 4; at += 1) {
    for (const side of [-1, 1]) {
      const fleck = new Mesh(stitch, thread);
      fleck.position.set(at * 0.044, 0.214 * side, 0.072 + 0.013 * (1 - Math.abs(at) / 4));
      fleck.rotation.z = 0.07 * side;
      root.add(fleck);
    }
  }
  root.add(face, back, edgeMesh);
  return {
    root,
    dispose(): void {
      root.removeFromParent();
      surface.dispose();
      fabric.dispose();
      stitching.dispose();
      thread.dispose();
      seam.dispose();
      stitch.dispose();
    },
  };
}
