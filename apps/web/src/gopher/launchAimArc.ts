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
import { beamNoodlePoint, createNoodleBundle } from "./beamNoodles";
import type { AimTrajectory } from "../aimTrajectory";

const segments = 32;
const sides = 12;
const mint = new Color(0x75f5ef);
const palette = [mint, new Color(0x74bafc), new Color(0xc99cff), new Color(0xf0abc9)];
const glint = new Color(0xd8fff9);
const ember = new Color(0xffa04f);
const tunnelPalette = [ember, new Color(0xffc35f), new Color(0xff784b), new Color(0xffbd72)];
const tunnelGlint = new Color(0xffe7b6);
const idealPalette = [mint, new Color(0x83dffa), new Color(0xb9faff)];
const idealFlightPalette = [new Color(0xffbb68), new Color(0xffe7b6), new Color(0xffa04f)];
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
function createDigEntry(group: Group, ideal: boolean) {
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
  stroke(0.145, 0.225, ideal ? 0xa7e7ee : 0xffbb68, 3);
  group.add(ring);
  return ring;
}

function placeDigEntry(
  entry: Group,
  data: DOMStringMap,
  key: string,
  origin: Vector3,
  pitch: number,
  yaw: number,
) {
  // Intersect the same ray, before advancing the visible beam past the rider.
  const distance = pitch < 0 ? origin.y / -Math.sin(pitch) : Infinity;
  entry.visible = distance <= maxEntryDistance;
  if (entry.visible) {
    const horizontal = distance * Math.cos(pitch);
    entry.position.set(
      origin.x - horizontal * Math.sin(yaw),
      0.018,
      origin.z - horizontal * Math.cos(yaw),
    );
    if (!data[key]) data[key] = "visible";
  } else {
    Reflect.deleteProperty(data, key);
  }
  return distance;
}

function tunnelOutline(tunneling: boolean, ideal: boolean): number {
  return tunneling && !ideal ? 0x61331a : 0x32315c;
}

export function createLaunchAimArc(
  group: Group,
  canvas: Pick<HTMLCanvasElement, "dataset">,
  ideal = false,
) {
  const data = canvas.dataset;
  const entryKey = ideal ? "idealDigEntry" : "digEntry";
  const angleKey = ideal ? "idealAimArc" : "aimArc";
  const beam = new Group();
  beam.name = ideal ? "Ideal dig aiming guide" : "Shot aiming guide";
  beam.visible = false;

  // Build the colorful unit beam once; scale and rotate it instead of reallocating buffers.
  const path = new LineCurve3(new Vector3(), new Vector3(0, 0, -1));
  const geometry = new TubeGeometry(path, segments, ideal ? 0.048 : 0.09, sides);
  const air = beamColors(ideal ? idealFlightPalette : palette, glint);
  const soil = beamColors(ideal ? idealPalette : tunnelPalette, tunnelGlint);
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
    new TubeGeometry(path, segments, ideal ? 0.065 : 0.12, sides),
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
  core.renderOrder = ideal ? 2 : 1;
  beam.add(outline, core);
  group.add(beam);
  const entry = createDigEntry(group, ideal);

  let noodles: ReturnType<typeof createNoodleBundle> | undefined;
  const lockedOrigin = new Vector3();
  let locked = false;
  function beamOrigin(rider: Vector3, freeze: boolean): Vector3 {
    if (freeze && !locked) lockedOrigin.copy(rider);
    locked = freeze;
    return locked ? lockedOrigin : rider;
  }
  function positionBeam(
    rider: Vector3,
    guide: AimTrajectory,
    tunneling: boolean,
    offset: number,
    shotLocked: boolean,
    cameraBacked: boolean,
  ): void {
    const origin = beamOrigin(rider, tunneling && shotLocked);
    // The AR dig is fired down the sling's centerline, not from the animated
    // rider's sideways sway. Use that same line before and after committing it.
    const x = cameraBacked && tunneling ? 0 : origin.x;
    beam.position.set(x, Math.max(0.7, origin.y + 0.67), origin.z - 0.18);
    const pitch = (guide.elevation * Math.PI) / 180;
    const yaw = (-offset * Math.PI) / 180;
    const groundDistance = placeDigEntry(entry, data, entryKey, beam.position, pitch, yaw);
    const clearance = tunneling ? 0.5 : 0;
    beam.position.y += clearance * Math.sin(pitch);
    beam.position.x -= clearance * Math.cos(pitch) * Math.sin(yaw);
    beam.position.z -= clearance * Math.cos(pitch) * Math.cos(yaw);
    beam.rotation.set(pitch, yaw, 0, "YXZ");
    const length = entry.visible
      ? Math.max(guide.lengthMeters, groundDistance + 0.45)
      : guide.lengthMeters;
    beam.scale.z = length - clearance;
  }
  function applyNoodles(seconds: number | undefined, tunneling: boolean): void {
    if (ideal) return;
    const showing = seconds !== undefined;
    core.visible = outline.visible = !showing;
    if (showing) {
      if (!noodles) {
        noodles = createNoodleBundle([0.037, 0.046, 0.04, 0.035]);
        noodles.root.name = "Beam Noodles";
        beam.add(noodles.root);
      }
      noodles.update((u, lane) => beamNoodlePoint(seconds, beam.scale.z, u, lane), tunneling);
      data.aimGuideMaterial = "noodles";
    } else Reflect.deleteProperty(data, "aimGuideMaterial");
    if (noodles) noodles.root.visible = showing;
  }
  return (
    guide: AimTrajectory | undefined,
    rider: Vector3,
    shotLocked = false,
    offset = 0,
    cameraBacked = false,
    noodlesSeconds?: number,
  ): boolean => {
    if (!guide) {
      locked = false;
      entry.visible = false;
      Reflect.deleteProperty(data, entryKey);
      beam.visible = false;
      applyNoodles(undefined, false);
      Reflect.deleteProperty(data, angleKey);
      return false;
    }

    const angle = guide.elevation.toString();
    if (data[angleKey] !== angle) data[angleKey] = angle;
    const tunneling = guide.elevation < 0;
    if (showingTunnel !== tunneling) {
      showingTunnel = tunneling;
      activeColor.array.set((tunneling ? soil : air).array);
      activeColor.needsUpdate = true;
      outline.material.color.setHex(tunnelOutline(tunneling, ideal));
    }
    // Keep the groundward guide readable through the floor and launcher.
    core.material.depthTest = outline.material.depthTest = !tunneling;
    core.material.opacity = tunneling ? 0.64 : 0.85;
    positionBeam(rider, guide, tunneling, offset, shotLocked, cameraBacked);
    beam.visible = true;
    applyNoodles(noodlesSeconds, tunneling);
    return true;
  };
}
