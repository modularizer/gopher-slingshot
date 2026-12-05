/** Draw the real, metre-scaled takeoff as a continuous, translucent beam. */
import {
  BackSide,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  Box3,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  TubeGeometry,
  Vector3,
} from "three";
import type { AimTrajectory } from "../aimTrajectory";

const segments = 48;
const sides = 12;
const mint = new Color(0x75f5ef);
const palette = [mint, new Color(0x74bafc), new Color(0xc99cff), new Color(0xf0abc9)];
const glint = new Color(0xd8fff9);

function makeBeamCore(path: CatmullRomCurve3) {
  const geometry = new TubeGeometry(path, segments, 0.09, sides);
  const colors: number[] = [];
  const color = new Color();
  for (let ring = 0; ring <= segments; ring++) {
    // Place one full color blend in the first half so it reads in the close-up.
    const phase = ((ring / segments) * 2) % 1;
    const stop = phase * palette.length;
    const index = Math.floor(stop);
    const fraction = stop - index;
    const blend = fraction * fraction * (3 - 2 * fraction);
    for (let side = 0; side <= sides; side++) {
      const sheen = (1 + Math.cos((side / sides - ring / segments) * 2 * Math.PI)) / 2;
      color
        .copy(palette[index] ?? mint)
        .lerp(palette[index + 1] ?? mint, blend)
        .lerp(glint, 0.28 * sheen);
      colors.push(color.r, color.g, color.b);
    }
  }
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return geometry;
}

export function createLaunchAimArc(group: Group, canvas: HTMLCanvasElement) {
  const beam = new Group();
  beam.name = "Solved air shot guide";
  beam.visible = false;

  const core = new Mesh(
    new BufferGeometry(),
    new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    }),
  );
  const outline = new Mesh(
    new BufferGeometry(),
    new MeshBasicMaterial({
      color: 0x32315c,
      transparent: true,
      opacity: 0.27,
      depthWrite: false,
      side: BackSide,
      fog: false,
      toneMapped: false,
    }),
  );
  core.renderOrder = 1;
  beam.add(outline, core);
  group.add(beam);

  let drawn: AimTrajectory | undefined;
  /** World-space box of the visible beam plus the ground under the rider, for framing insets. */
  const bounds = new Box3();
  const point = new Vector3();
  const draw = (guide: AimTrajectory | undefined, rider: Vector3): boolean => {
    if (!guide || guide.points.length < 2) {
      beam.visible = false;
      delete canvas.dataset.aimArc;
      return false;
    }

    if (drawn !== guide) {
      const path = new CatmullRomCurve3(guide.points.map(([x, y, z]) => new Vector3(x, y, z)));
      // A faint cool rim preserves contrast without making the beam opaque.
      core.geometry.dispose();
      outline.geometry.dispose();
      core.geometry = makeBeamCore(path);
      outline.geometry = new TubeGeometry(path, segments, 0.12, sides);
      drawn = guide;
    }

    const angle = guide.elevation.toString();
    if (canvas.dataset.aimArc !== angle) canvas.dataset.aimArc = angle;
    beam.position.set(rider.x, Math.max(0.7, rider.y + 0.67), rider.z - 0.18);
    beam.visible = true;
    bounds.makeEmpty();
    bounds.expandByPoint(point.set(beam.position.x, 0, beam.position.z));
    for (const [x, y, z] of guide.points) {
      bounds.expandByPoint(
        point.set(x + beam.position.x, y + beam.position.y, z + beam.position.z),
      );
    }
    return true;
  };
  return Object.assign(draw, { bounds });
}
