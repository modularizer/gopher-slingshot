/** Offline results globe with true geocentric shot geometry. */
import { releaseRenderer } from "./gopher/releaseRenderer";
import { type GeoPoint, type TrajectorySample } from "@gopher/engine";
import {
  AmbientLight,
  type CanvasTexture,
  DirectionalLight,
  Group,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  Spherical,
  SRGBColorSpace,
  Vector3,
  Vector2,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { makeLandingFinder } from "./globeLandingFinder";
import { earthTexture } from "./matchGlobeTexture";
import { fitRenderBuffer, isCompactCanvas } from "./gopher/renderBudget";
import { visibleFrames } from "./gopher/visibleFrames";
import { globeLayers } from "./matchGlobeLayers";
import { disposeMesh, ecef, revealEntry, surface, traceTrack } from "./matchGlobeArt";
export { globeBeamStyle, globeShotColor } from "./matchGlobeArt";
import { sharedGlobeTracks } from "./sharedGlobeTracks";

export interface MatchGlobeShot {
  round: number;
  origin: GeoPoint;
  originName: string;
  target: GeoPoint;
  targetName: string;
  approximate?: boolean | undefined;
  trajectory?: readonly TrajectorySample[] | undefined;
  landing?: GeoPoint | null | undefined;
  score?: number | undefined;
  /** Multiplayer identity; private globes still use a different color for each round. */
  color?: string | undefined;
  /** This viewer’s own shot on a shared globe. */
  local?: boolean | undefined;
  playerId?: string | undefined;
  mode?: "flight" | "tunnel" | undefined;
}

function makeEarth(scene: Scene, portrait: boolean | undefined): CanvasTexture {
  const texture = earthTexture();
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  const earth = new Mesh(
    new SphereGeometry(1, 72, 48),
    new MeshStandardMaterial({ map: texture, roughness: 1 }),
  );
  earth.scale.y = 0.99665;
  scene.add(earth, new AmbientLight(portrait ? "#d5ede9" : "#bddcf5", portrait ? 1.95 : 1.35));
  const sun = new DirectionalLight("#fff2cb", 2.0);
  sun.position.set(4, 5, 3);
  scene.add(sun);
  return texture;
}

function globeDistance(portrait: boolean | undefined): number {
  return portrait ? 3.17 : 3.6;
}

function globeZoom(aspect: number, compactResults: boolean, portrait: boolean | undefined): number {
  const compact = compactResults && matchMedia("(max-width: 720px)").matches;
  return Math.min(1, aspect / (portrait ? 1 : 1.18)) * (compact ? 1.14 : 1);
}

export function mountMatchGlobe(
  canvas: HTMLCanvasElement,
  shots: readonly MatchGlobeShot[],
  {
    animated = false,
    compactResults = false,
    sharedArchive = false,
    landingOverview = false,
    landingCloseup = false,
    portrait,
  }: {
    animated?: boolean;
    compactResults?: boolean;
    sharedArchive?: boolean;
    landingOverview?: boolean;
    landingCloseup?: boolean;
    portrait?: boolean;
  } = {},
) {
  const renderer = new WebGLRenderer({ canvas, antialias: !isCompactCanvas(canvas), alpha: true });
  const scene = new Scene();
  const texture = makeEarth(scene, portrait);
  const camera = new PerspectiveCamera(40, 1, 0.025, 55);
  const first = shots.find((shot) => shot.local && (shot.trajectory?.length ?? 0) >= 2) ?? shots[0];
  const orientation = first
    ? surface(first.origin).add(surface(first.target).multiplyScalar(0.48))
    : new Vector3(1, 0.4, 0);
  camera.position.copy(orientation.normalize().multiplyScalar(globeDistance(portrait)));
  const orbit = new OrbitControls(camera, canvas);
  orbit.enablePan = false;
  orbit.minDistance = 1.42;
  orbit.maxDistance = 11;
  orbit.rotateSpeed = 0.65;
  orbit.zoomSpeed = 0.75;
  const root = new Group();
  scene.add(root);
  const layers = globeLayers(root, shots, { animated, sharedArchive, landingOverview });
  const { records, dots, art } = layers;
  let shown = -1;
  const loop = visibleFrames(canvas, (now) => {
    const moving = finder.draw(now);
    renderer.render(scene, camera);
    return moving ? 0 : undefined;
  });
  const finder = makeLandingFinder(canvas, scene, camera, orbit, root, loop.wake, landingCloseup);
  function resize(): void {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    camera.aspect = width / height;
    camera.zoom = globeZoom(camera.aspect, compactResults, portrait);
    camera.updateProjectionMatrix();
    fitRenderBuffer(renderer, canvas);
    dots?.resize(renderer.getDrawingBufferSize(new Vector2()).x / width);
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
    dots?.visible(progress >= 1);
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
        (shot) => layers.makeArt(shot),
        (target) => {
          layers.targetArt(target);
        },
        focus,
        () => {
          dots?.commit();
          loop.wake();
        },
        landingOverview,
      )
    : undefined;
  return {
    clearOverlay() {
      layers.clearPaths();
      loop.wake();
    },
    appendOverlay(batch: readonly MatchGlobeShot[]) {
      layers.addPaths(batch);
      loop.wake();
    },
    select,
    shared,
    reveal,
    revealTogether,
    nudge,
    findLanding: finder.find,
    stopLanding: finder.stop,
    dispose(): void {
      finder.dispose();
      observer.disconnect();
      loop.dispose();
      orbit.dispose();
      scene.traverse(disposeMesh);
      dots?.dispose();
      texture.dispose();
      releaseRenderer(renderer, canvas);
    },
  };
}
