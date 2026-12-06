/** Draw the metre-scaled aiming direction as a continuous, translucent beam. */
import {
  BackSide,
  LineCurve3,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  TubeGeometry,
  Vector3,
} from "three";
import type { AimTrajectory } from "../aimTrajectory";

const segments = 32;
const sides = 12;
const mint = new Color(0x75f5ef);
const palette = [mint, new Color(0x74bafc), new Color(0xc99cff), new Color(0xf0abc9)];
const glint = new Color(0xd8fff9);

function makeBeamCore(path: LineCurve3) {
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
  beam.name = "Air shot aiming guide";
  beam.visible = false;

  // Build the colorful unit beam once; scale and rotate it instead of reallocating buffers.
  const path = new LineCurve3(new Vector3(), new Vector3(0, 0, -1));
  const core = new Mesh(
    makeBeamCore(path),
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
    new TubeGeometry(path, segments, 0.12, sides),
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

  return (guide: AimTrajectory | undefined, rider: Vector3): boolean => {
    if (!guide) {
      beam.visible = false;
      delete canvas.dataset.aimArc;
      return false;
    }

    const angle = guide.elevation.toString();
    if (canvas.dataset.aimArc !== angle) canvas.dataset.aimArc = angle;
    beam.position.set(rider.x, Math.max(0.7, rider.y + 0.67), rider.z - 0.18);
    beam.rotation.x = (guide.elevation * Math.PI) / 180;
    beam.scale.z = guide.lengthMeters;
    beam.visible = true;
    return true;
  };
}
