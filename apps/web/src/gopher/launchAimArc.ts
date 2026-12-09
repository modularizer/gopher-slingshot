/** Draw the metre-scaled aiming direction as a continuous, translucent beam. */
import {
  BackSide,
  LineCurve3,
  RingGeometry,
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
const ember = new Color(0xffa04f);
const tunnelPalette = [ember, new Color(0xffc35f), new Color(0xff784b), new Color(0xffbd72)];
const tunnelGlint = new Color(0xffe7b6);
const maxEntryDistance = 18;

function beamColors(stops: Color[], highlight: Color) {
  const colors: number[] = [];
  const color = new Color();
  for (let ring = 0; ring <= segments; ring++) {
    // Place one full color blend in the first half so it reads in the close-up.
    const phase = ((ring / segments) * 2) % 1;
    const stop = phase * stops.length;
    const index = Math.floor(stop);
    const fraction = stop - index;
    const blend = fraction * fraction * (3 - 2 * fraction);
    for (let side = 0; side <= sides; side++) {
      const sheen = (1 + Math.cos((side / sides - ring / segments) * 2 * Math.PI)) / 2;
      color
        .copy(stops[index] ?? mint)
        .lerp(stops[index + 1] ?? stops[0] ?? mint, blend)
        .lerp(highlight, 0.28 * sheen);
      colors.push(color.r, color.g, color.b);
    }
  }
  return new Float32BufferAttribute(colors, 3);
}

/** The camera feed has no depth map. Mark the intersection with the stage's level ground. */
function createDigEntry(group: Group) {
  const ring = new Group();
  ring.name = "Dig ground entry";
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  const stroke = (inner: number, outer: number, color: number, order: number) => {
    const mesh = new Mesh(
      new RingGeometry(inner, outer, 32),
      new MeshBasicMaterial({
        color,
        depthTest: false,
        depthWrite: false,
        transparent: true,
        fog: false,
        toneMapped: false,
      }),
    );
    mesh.renderOrder = order;
    ring.add(mesh);
  };
  stroke(0.1, 0.26, 0x402114, 2);
  stroke(0.145, 0.225, 0xffbb68, 3);
  group.add(ring);
  return ring;
}

function placeDigEntry(entry: Group, canvas: HTMLCanvasElement, origin: Vector3, pitch: number) {
  // Intersect the same ray, before advancing the visible beam past the rider.
  const distance = pitch < 0 ? origin.y / -Math.sin(pitch) : Infinity;
  entry.visible = distance <= maxEntryDistance;
  if (entry.visible) {
    entry.position.set(origin.x, 0.018, origin.z - distance * Math.cos(pitch));
    if (!canvas.dataset.digEntry) canvas.dataset.digEntry = "visible";
  } else {
    delete canvas.dataset.digEntry;
  }
  return distance;
}

export function createLaunchAimArc(group: Group, canvas: HTMLCanvasElement) {
  const beam = new Group();
  beam.name = "Shot aiming guide";
  beam.visible = false;

  // Build the colorful unit beam once; scale and rotate it instead of reallocating buffers.
  const path = new LineCurve3(new Vector3(), new Vector3(0, 0, -1));
  const geometry = new TubeGeometry(path, segments, 0.09, sides);
  const air = beamColors(palette, glint);
  const soil = beamColors(tunnelPalette, tunnelGlint);
  const activeColor = air.clone();
  geometry.setAttribute("color", activeColor);
  let showingTunnel = false;
  const core = new Mesh(
    geometry,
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
  const entry = createDigEntry(group);

  return (guide: AimTrajectory | undefined, rider: Vector3): boolean => {
    if (!guide) {
      entry.visible = false;
      delete canvas.dataset.digEntry;
      beam.visible = false;
      delete canvas.dataset.aimArc;
      return false;
    }

    const angle = guide.elevation.toString();
    if (canvas.dataset.aimArc !== angle) canvas.dataset.aimArc = angle;
    const tunneling = guide.elevation < 0;
    if (showingTunnel !== tunneling) {
      showingTunnel = tunneling;
      activeColor.array.set((tunneling ? soil : air).array);
      activeColor.needsUpdate = true;
      outline.material.color.setHex(tunneling ? 0x61331a : 0x32315c);
    }
    // The dirt would hide the downward beam. Treat it as a translucent X-ray guide,
    // without changing the regular flight beam’s occlusion.
    core.material.depthTest = outline.material.depthTest = !tunneling;
    core.material.opacity = tunneling ? 0.64 : 0.85;
    beam.position.set(rider.x, Math.max(0.7, rider.y + 0.67), rider.z - 0.18);
    const pitch = (guide.elevation * Math.PI) / 180;
    const groundDistance = placeDigEntry(entry, canvas, beam.position, pitch);
    const clearance = tunneling ? 0.5 : 0;
    beam.position.y += clearance * Math.sin(pitch);
    beam.position.z -= clearance * Math.cos(pitch);
    beam.rotation.x = pitch;
    const length = entry.visible
      ? Math.max(guide.lengthMeters, groundDistance + 0.45)
      : guide.lengthMeters;
    beam.scale.z = length - clearance;
    beam.visible = true;
    return true;
  };
}
