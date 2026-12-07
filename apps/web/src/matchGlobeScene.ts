/** Offline results globe with true geocentric shot geometry. */
import { releaseRenderer } from "./gopher/releaseRenderer";
import { toEcef, type GeoPoint, type TrajectorySample } from "@gopher/engine";
import {
  AmbientLight,
  BoxGeometry,
  type BufferGeometry,
  type CanvasTexture,
  Color,
  DirectionalLight,
  Group,
  type InterleavedBufferAttribute,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  Spherical,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
  type Material,
} from "three";
import { Line2 } from "three/addons/lines/Line2.js";
import { LineGeometry } from "three/addons/lines/LineGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { earthTexture } from "./matchGlobeTexture";
import { fitRenderBuffer, isCompactCanvas } from "./gopher/renderBudget";
import { visibleFrames } from "./gopher/visibleFrames";
import { sharedGlobeTracks } from "./sharedGlobeTracks";

export interface MatchGlobeShot {
  round: number;
  origin: GeoPoint;
  originName: string;
  target: GeoPoint;
  targetName: string;
  trajectory?: readonly TrajectorySample[] | undefined;
  score: number;
  /** Multiplayer identity; private globes still use a different color for each round. */
  color?: string | undefined;
  /** This viewer’s own shot on a shared globe. */
  local?: boolean | undefined;
  playerId?: string | undefined;
  mode?: "flight" | "tunnel" | undefined;
}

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
function ecef(point: GeoPoint): Vector3 {
  const [x, y, z] = toEcef(point);
  return new Vector3(x / radius, z / radius, -y / radius);
}
function surface(point: GeoPoint): Vector3 {
  return ecef({ ...point, heightMeters: 0 }).multiplyScalar(1.012);
}

interface GlobeTrack {
  path: Vector3[];
  geometry: LineGeometry;
  material: LineMaterial;
  cursor: Mesh;
  landing: Mesh;
  partial: number;
  distances: Float32Array | undefined;
}
interface ShotArt {
  round: number;
  playerId: string | undefined;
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
function targetCross(scene: Group, at: Vector3, color: Color): MeshBasicMaterial {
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

function shotTrack(shot: MatchGlobeShot, group: Group, color: Color): GlobeTrack | undefined {
  const path = shot.trajectory?.map(({ position }) => ecef(position));
  if (!path || path.length < 2) return;
  const underground = isUnderground(shot);
  const style = globeBeamStyle(shot.local === true, underground);
  const geometry = new LineGeometry().setPositions(path.flatMap((point) => point.toArray()));
  const material = new LineMaterial({
    color: color.getHex(),
    linewidth: style.linewidth,
    alphaToCoverage: true,
    transparent: true,
    opacity: style.opacity,
    dashed: underground,
    dashSize: 0.028,
    gapSize: 0.024,
    depthTest: !underground,
    depthWrite: !underground,
  });
  const track = new Line2(geometry, material);
  track.renderOrder = style.renderOrder;
  if (underground) track.computeLineDistances();
  group.add(track);
  const ending = path.at(-1);
  const beginning = path[0];
  if (!ending || !beginning) return;
  const landing = marker(group, ending, color, 0.011 * style.markerScale);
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
    distances: originalDistances(geometry, path.length - 1, underground),
  };
}
function addShot(shot: MatchGlobeShot, root: Group, shared = false): ShotArt {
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
  return { round: shot.round, playerId: shot.playerId, materials, group, track };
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

function traceTrack(track: GlobeTrack, progress: number, active: boolean): void {
  const last = track.path.length - 1;
  const traced = Math.max(0, Math.min(1, progress)) * last;
  const current = Math.floor(traced);
  const fraction = traced - current;
  const restored = track.path[track.partial + 1];
  if (track.partial >= 0 && restored && (track.partial !== current || fraction === 0))
    setTraceEndpoint(track, track.partial, restored, 1);
  track.partial = -1;
  track.geometry.instanceCount = Math.ceil(traced);
  track.landing.visible = current === last;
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

function revealEntry(entry: ShotArt, offset: number, progress: number, active: boolean): void {
  entry.group.visible = offset <= 0;
  if (!entry.group.visible) return;
  const current = offset === 0;
  for (const { material, opacity } of entry.materials)
    material.opacity = current ? opacity : opacity * 0.45;
  if (entry.track) traceTrack(entry.track, current ? progress : 1, current && active);
}

function makeEarth(scene: Scene): CanvasTexture {
  const texture = earthTexture();
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  const earth = new Mesh(
    new SphereGeometry(1, 72, 48),
    new MeshStandardMaterial({ map: texture, roughness: 1 }),
  );
  earth.scale.y = 0.99665;
  scene.add(earth, new AmbientLight("#bddcf5", 1.35));
  const sun = new DirectionalLight("#fff2cb", 2.0);
  sun.position.set(4, 5, 3);
  scene.add(sun);
  return texture;
}

export function mountMatchGlobe(
  canvas: HTMLCanvasElement,
  shots: readonly MatchGlobeShot[],
  {
    animated = false,
    compactResults = false,
    sharedArchive = false,
  }: { animated?: boolean; compactResults?: boolean; sharedArchive?: boolean } = {},
) {
  const renderer = new WebGLRenderer({ canvas, antialias: !isCompactCanvas(canvas), alpha: true });
  const scene = new Scene();
  const texture = makeEarth(scene);
  const camera = new PerspectiveCamera(40, 1, 0.025, 55);
  const first = shots.find((shot) => shot.local && (shot.trajectory?.length ?? 0) >= 2) ?? shots[0];
  const orientation = first
    ? surface(first.origin).add(surface(first.target).multiplyScalar(0.48))
    : new Vector3(1, 0.4, 0);
  camera.position.copy(orientation.normalize().multiplyScalar(3.6));
  const orbit = new OrbitControls(camera, canvas);
  orbit.enablePan = false;
  orbit.minDistance = 1.42;
  orbit.maxDistance = 11;
  orbit.rotateSpeed = 0.65;
  orbit.zoomSpeed = 0.75;
  const root = new Group();
  scene.add(root);
  const records = [...shots];
  const art = records.map((shot) => addShot(shot, root, sharedArchive));
  if (animated) for (const entry of art) entry.group.visible = false;
  let shown = -1;
  const loop = visibleFrames(canvas, () => {
    renderer.render(scene, camera);
    return undefined;
  });
  function resize(): void {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    camera.aspect = width / height;
    const compact = compactResults && matchMedia("(max-width: 720px)").matches;
    camera.zoom = Math.min(1, camera.aspect / 1.18) * (compact ? 1.14 : 1);
    camera.updateProjectionMatrix();
    fitRenderBuffer(renderer, canvas);
    loop.wake();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  orbit.addEventListener("change", loop.wake);
  orbit.update();
  resize();
  function focus(shot: MatchGlobeShot): void {
    const middle = shot.trajectory?.[Math.floor(shot.trajectory.length / 2)]?.position;
    const aim = surface(shot.origin).add(surface(shot.target).multiplyScalar(0.56));
    if (animated && middle) aim.add(ecef(middle).multiplyScalar(0.52));
    camera.position.copy(aim.normalize().multiplyScalar(Math.max(3.6, camera.position.length())));
    orbit.update();
  }
  function select(round: number | null): void {
    for (const entry of art)
      for (const { material, opacity } of entry.materials)
        material.opacity = round == null || round === entry.round ? opacity : 0.19;
    const picked = records.find((shot) => shot.round === round);
    if (picked) focus(picked);
    loop.wake();
  }
  function reveal(index: number, progress: number, active = true): void {
    for (const [slot, entry] of art.entries()) revealEntry(entry, slot - index, progress, active);
    const shot = records[index];
    if (shot && shown !== index) {
      shown = index;
      focus(shot);
    }
    loop.wake();
  }
  function revealTogether(progress: number, active: boolean): void {
    for (const entry of art) {
      if (!entry.track) continue;
      entry.group.visible = true;
      traceTrack(entry.track, progress, active);
    }
    loop.wake();
  }
  function nudge(key: string): boolean {
    const s = new Spherical().setFromVector3(camera.position);
    const angle: Record<string, [number, number]> = {
      ArrowLeft: [-0.14, 0],
      ArrowRight: [0.14, 0],
      ArrowUp: [0, -0.14],
      ArrowDown: [0, 0.14],
    };
    const delta = angle[key];
    if (delta) {
      s.theta += delta[0];
      s.phi += delta[1];
      s.makeSafe();
    } else if (key === "=" || key === "+" || key === "-") {
      s.radius = Math.max(1.42, Math.min(11, s.radius * (key === "-" ? 1.14 : 0.88)));
    } else return false;
    camera.position.setFromSpherical(s);
    orbit.update();
    return true;
  }
  const shared = sharedArchive
    ? sharedGlobeTracks(
        records,
        art,
        (shot) => addShot(shot, root, true),
        (target) => {
          targetCross(root, surface(target), new Color("#e2e9d9"));
        },
        focus,
        loop.wake,
      )
    : undefined;
  return {
    select,
    shared,
    reveal,
    revealTogether,
    nudge,
    dispose(): void {
      observer.disconnect();
      loop.dispose();
      orbit.dispose();
      scene.traverse((item) => {
        if (!(item instanceof Mesh)) return;
        (item.geometry as BufferGeometry).dispose();
        (Array.isArray(item.material) ? item.material : [item.material]).forEach(
          (material: Material) => {
            material.dispose();
          },
        );
      });
      texture.dispose();
      releaseRenderer(renderer, canvas);
    },
  };
}
