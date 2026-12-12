/** Draw authoritative globe paths and their markers. */
import { toEcef, type GeoPoint } from "@gopher/engine";
import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  Group,
  type InterleavedBufferAttribute,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  Vector3,
  type Material,
} from "three";
import { Line2 } from "three/addons/lines/Line2.js";
import { LineGeometry } from "three/addons/lines/LineGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import type { MatchGlobeShot } from "./matchGlobeScene";

const roundColors = [
  "#7ae7ee",
  "#ffce79",
  "#f898bc",
  "#bca9ff",
  "#a3ec9c",
  "#fa9d7c",
  "#8abfff",
  "#f0e58e",
  "#ddaff4",
  "#6de0bd",
];
export function globeShotColor(shot: Pick<MatchGlobeShot, "color" | "round">): string {
  return shot.color ?? roundColors[(shot.round - 1) % roundColors.length] ?? "#a7dfaa";
}
const radius = 6378137;
export function ecef(point: GeoPoint): Vector3 {
  const [x, y, z] = toEcef(point);
  return new Vector3(x / radius, z / radius, -y / radius);
}
export function surface(point: GeoPoint): Vector3 {
  return ecef({ ...point, heightMeters: 0 }).multiplyScalar(1.012);
}

interface GlobeTrack {
  path: Vector3[];
  geometry: LineGeometry;
  material: LineMaterial;
  cursor: Mesh;
  landing: Mesh | undefined;
  partial: number;
  distances: Float32Array | undefined;
}
export interface ShotArt {
  round: number;
  playerId: string | undefined;
  local: boolean;
  group: Group;
  track: GlobeTrack | undefined;
  materials: { material: Material; opacity: number }[];
}
function marker(scene: Group, at: Vector3, color: Color, radius: number): Mesh {
  const marker = new Mesh(new SphereGeometry(radius, 12, 8), new MeshBasicMaterial({ color }));
  marker.position.copy(at);
  scene.add(marker);
  return marker;
}
/** Two crossed bars lying on the surface at the target, in the round's colour. */
export function targetCross(scene: Group, at: Vector3, color: Color): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ color, transparent: true });
  const cross = new Group();
  for (const turn of [Math.PI / 4, -Math.PI / 4]) {
    const bar = new Mesh(new BoxGeometry(0.06, 0.006, 0.012), material);
    bar.rotation.y = turn;
    bar.renderOrder = 4;
    cross.add(bar);
  }
  cross.position.copy(at);
  cross.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), at.clone().normalize());
  scene.add(cross);
  return material;
}
function isUnderground(shot: MatchGlobeShot): boolean {
  return (
    shot.mode === "tunnel" ||
    Boolean(shot.trajectory?.some(({ position }) => position.heightMeters < -5000))
  );
}
function originalDistances(
  geometry: LineGeometry,
  count: number,
  dashed: boolean,
): Float32Array | undefined {
  if (!dashed) return;
  const distances = geometry.getAttribute("instanceDistanceEnd");
  return Float32Array.from({ length: count }, (_, i) => distances.getX(i));
}
export function globeBeamStyle(local: boolean, underground: boolean) {
  return {
    linewidth: local ? 3.8 : 2.1,
    opacity: underground ? (local ? 0.94 : 0.67) : local ? 1 : 0.96,
    renderOrder: (underground ? 2 : 1) + (local ? 0.5 : 0),
    markerScale: local ? 1.28 : 1,
  };
}

function landingPosition(shot: MatchGlobeShot, endpoint: Vector3) {
  if (shot.landing === undefined) return endpoint;
  return shot.landing && surface(shot.landing);
}

function shotTrack(shot: MatchGlobeShot, group: Group, color: Color): GlobeTrack | undefined {
  const path = shot.trajectory?.map(({ position }) => ecef(position));
  if (!path || path.length < 2) return;
  const underground = isUnderground(shot);
  const dashed = underground || shot.approximate === true;
  const style = globeBeamStyle(shot.local === true, underground);
  const geometry = new LineGeometry().setPositions(path.flatMap((point) => point.toArray()));
  const material = new LineMaterial({
    color: color.getHex(),
    linewidth: style.linewidth,
    alphaToCoverage: true,
    transparent: true,
    opacity: style.opacity,
    dashed,
    dashSize: 0.028,
    gapSize: 0.024,
    depthTest: !underground,
    depthWrite: !underground,
  });
  const track = new Line2(geometry, material);
  track.renderOrder = style.renderOrder;
  if (dashed) track.computeLineDistances();
  group.add(track);
  const ending = path.at(-1);
  const beginning = path[0];
  if (!ending || !beginning) return;
  const at = landingPosition(shot, ending);
  const landing = at ? marker(group, at, color, 0.011 * style.markerScale) : undefined;
  const cursor = marker(group, beginning, color, 0.016 * style.markerScale);
  cursor.visible = false;
  if (underground) {
    cursor.renderOrder = 3;
    (cursor.material as Material).depthTest = false;
  }
  return {
    path,
    geometry,
    material,
    cursor,
    landing,
    partial: -1,
    distances: originalDistances(geometry, path.length - 1, dashed),
  };
}
export function addShot(shot: MatchGlobeShot, root: Group, shared = false): ShotArt {
  const group = new Group();
  const color = new Color(globeShotColor(shot));
  root.add(group);
  const materials: ShotArt["materials"] = [];
  // The launch point is left unmarked; the target is an X and the arc's landing is a dot.
  if (!shared) {
    const cross = targetCross(group, surface(shot.target), color);
    materials.push({ material: cross, opacity: 1 });
  }
  const track = shotTrack(shot, group, color);
  if (track)
    materials.push({
      material: track.material,
      opacity: track.material.opacity,
    });
  return {
    round: shot.round,
    playerId: shot.playerId,
    local: shot.local === true,
    materials,
    group,
    track,
  };
}

function setTraceEndpoint(
  track: GlobeTrack,
  segment: number,
  point: Vector3,
  fraction: number,
): void {
  const ends = track.geometry.getAttribute("instanceEnd") as InterleavedBufferAttribute;
  ends.setXYZ(segment, point.x, point.y, point.z);
  ends.data.needsUpdate = true;
  const distance = track.distances?.[segment];
  if (distance === undefined) return;
  const distances = track.geometry.getAttribute(
    "instanceDistanceEnd",
  ) as InterleavedBufferAttribute;
  const start = track.distances?.[segment - 1] ?? 0;
  distances.setX(segment, start + (distance - start) * fraction);
  distances.data.needsUpdate = true;
}

export function traceTrack(track: GlobeTrack, progress: number, active: boolean): void {
  const last = track.path.length - 1;
  const traced = Math.max(0, Math.min(1, progress)) * last;
  const current = Math.floor(traced);
  const fraction = traced - current;
  const restored = track.path[track.partial + 1];
  if (track.partial >= 0 && restored && (track.partial !== current || fraction === 0))
    setTraceEndpoint(track, track.partial, restored, 1);
  track.partial = -1;
  track.geometry.instanceCount = Math.ceil(traced);
  if (track.landing) track.landing.visible = current === last;
  track.cursor.visible = active && current < last;
  const a = track.path[current];
  const b = track.path[current + 1];
  if (!a || !b) return;
  const tip = track.cursor.position.copy(a).lerp(b, fraction);
  if (fraction > 0) {
    setTraceEndpoint(track, current, tip, fraction);
    track.partial = current;
  }
}

export function revealEntry(
  entry: ShotArt,
  offset: number,
  progress: number,
  active: boolean,
): void {
  entry.group.visible = offset <= 0;
  if (!entry.group.visible) return;
  const current = offset === 0;
  for (const { material, opacity } of entry.materials)
    material.opacity = current ? opacity : opacity * 0.45;
  if (entry.track) traceTrack(entry.track, current ? progress : 1, current && active);
}

export function disposeMesh(item: unknown): void {
  if (!(item instanceof Mesh)) return;
  (item.geometry as BufferGeometry).dispose();
  (Array.isArray(item.material) ? item.material : [item.material]).forEach((material: Material) => {
    material.dispose();
  });
}
