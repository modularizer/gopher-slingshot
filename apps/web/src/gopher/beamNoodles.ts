/** Real tube geometry reused while dragging; the normal aim direction remains authoritative. */
import {
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
} from "three";

const rings = 108;
const sides = 8;
const colors = [0xffe592, 0xf1a64b, 0xf9c15c, 0xf8d37e];
type Strand = Mesh<BufferGeometry, MeshBasicMaterial>;
export type NoodlePoint = (amount: number, lane: number) => readonly [number, number, number];

function noodleGeometry(color: number): BufferGeometry {
  const geometry = new BufferGeometry();
  const coordinates = new Float32BufferAttribute(new Float32Array((rings + 1) * sides * 3), 3);
  const tint: number[] = [];
  const indices: number[] = [];
  coordinates.setUsage(DynamicDrawUsage);
  const shade = new Color(color);
  const lamp = new Color(0xffffff);
  for (let ring = 0; ring <= rings; ring++) {
    for (let side = 0; side < sides; side++) {
      shade
        .setHex(color)
        .multiplyScalar(0.62 + 0.38 * Math.max(0, Math.sin((side / sides) * Math.PI * 2)));
      shade.lerp(lamp, 0.07 * Math.max(0, Math.sin((side / sides) * Math.PI * 2)));
      tint.push(shade.r, shade.g, shade.b);
      if (ring >= rings) continue;
      const here = ring * sides + side;
      const adjacent = ring * sides + ((side + 1) % sides);
      indices.push(here, here + sides, adjacent, adjacent, here + sides, adjacent + sides);
    }
  }
  geometry.setAttribute("position", coordinates);
  geometry.setAttribute("color", new Float32BufferAttribute(tint, 3));
  geometry.setIndex(indices);
  return geometry;
}

/** Hold one material and one GPU buffer per strand, regardless of device movement. */
export function createNoodleBundle(radii: readonly number[]) {
  const root = new Group();
  const strands = radii.map((_, lane) => {
    const strand = new Mesh(
      noodleGeometry(colors[lane % colors.length] ?? 0xffd570),
      new MeshBasicMaterial({
        vertexColors: true,
        side: DoubleSide,
        toneMapped: false,
        fog: false,
      }),
    );
    strand.frustumCulled = false;
    strand.renderOrder = 1;
    root.add(strand);
    return strand;
  });
  function fill(strand: Strand, lane: number, point: NoodlePoint): void {
    const position = strand.geometry.getAttribute("position");
    const radius = radii[lane] ?? 0.03;
    for (let ring = 0; ring <= rings; ring++) {
      const fraction = ring / rings;
      const [x, y, z] = point(fraction, lane);
      const width = radius * (0.65 + 0.35 * Math.sin(Math.PI * fraction) ** 0.35);
      for (let side = 0; side < sides; side++) {
        const angle = (side / sides) * Math.PI * 2;
        position.setXYZ(
          ring * sides + side,
          x + Math.cos(angle) * width,
          y + Math.sin(angle) * width,
          z,
        );
      }
    }
    position.needsUpdate = true;
  }
  return {
    root,
    update(point: NoodlePoint, throughGround = false): void {
      strands.forEach((strand, lane) => {
        strand.material.depthTest = !throughGround;
        fill(strand, lane, point);
      });
    },
    dispose(): void {
      root.removeFromParent();
      for (const strand of strands) {
        strand.geometry.dispose();
        strand.material.dispose();
      }
    },
  };
}

export function beamNoodlePoint(
  time: number,
  meters: number,
  u: number,
  lane: number,
): readonly [number, number, number] {
  // Small bends near the fork, progressively wider waves away from the true guide origin.
  const along = meters * u;
  const spread = Math.min(1, along * 1.25) * (1 - u * 0.26);
  const phase = along * 2.29 - time * 6.2;
  const strand = lane - 1.5;
  const x = spread * (0.27 * Math.sin(phase + lane * 1.08) + 0.13 * strand);
  const y = spread * (0.35 * Math.cos(phase * 0.86 - lane * 0.66) - 0.1 - 0.068 * strand);
  return [x, y, -u];
}
