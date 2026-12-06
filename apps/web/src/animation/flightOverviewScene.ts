/** Render and inspect the entire real authored arc as an orbitable scale miniature. */
import { releaseRenderer } from "../gopher/releaseRenderer";
import {
  ACESFilmicToneMapping,
  AmbientLight,
  CanvasTexture,
  Color,
  CurvePath,
  DirectionalLight,
  Float32BufferAttribute,
  Fog,
  Group,
  HemisphereLight,
  LineCurve3,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Points,
  LineSegments,
  Scene,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Curve,
  type Object3D,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { CinematicRoute } from "../gopher/cinematicFlight";
import type { LaunchSceneId } from "../gopher/launchScenes";
import { addOverviewDiorama } from "./flightOverviewDiorama";
import {
  createFlightOverviewLayout,
  type FlightOverviewLayout,
  type OverviewChapterId,
} from "./flightOverviewRoute";
import { addOverviewWeather } from "./flightOverviewWeather";
import { fitRenderBuffer, isCompactCanvas } from "../gopher/renderBudget";
import { visibleFrames } from "../gopher/visibleFrames";

const glowColors = [0x9dffd3, 0x87ebf9, 0xbca7fc, 0xff917a] as const;

function paintLine(geometry: TubeGeometry): void {
  const count = geometry.getAttribute("position").count;
  const stride = geometry.parameters.radialSegments + 1;
  const stops = glowColors.map((hex) => new Color(hex));
  const hue = new Color();
  const rgb: number[] = [];
  for (let i = 0; i < count; i++) {
    const t = (Math.floor(i / stride) / geometry.parameters.tubularSegments) * (stops.length - 1);
    const a = Math.floor(t);
    const from = stops[a] ?? hue;
    const to = stops[a + 1] ?? from;
    hue.copy(from).lerp(to, t - a);
    rgb.push(hue.r, hue.g, hue.b);
  }
  geometry.setAttribute("color", new Float32BufferAttribute(rgb, 3));
}

function routeTube(
  root: Group,
  curve: Curve<Vector3>,
  resolution: number,
  baseRadius: number,
): void {
  const halos = [
    [baseRadius * 2.9, 0.092, 0],
    [baseRadius * 1.72, 0.23, 1],
    [baseRadius, 0.96, 2],
  ] as const;
  for (const [width, opacity, order] of halos) {
    const geometry = new TubeGeometry(curve, resolution, width, 7, false);
    paintLine(geometry);
    const tone = new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      depthTest: order < 2,
      opacity,
      toneMapped: false,
    });
    const layer = new Mesh(geometry, tone);
    layer.renderOrder = 10 + order;
    root.add(layer);
  }
}

function routeLine(root: Group, layout: FlightOverviewLayout): void {
  routeTube(root, layout.path, 260, 0.04);
  const launch = new CurvePath<Vector3>();
  const samples = layout.launchArc;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1];
    const b = samples[i];
    if (a && b && a.distanceToSquared(b) > 0.000001) launch.add(new LineCurve3(a, b));
  }
  if (launch.curves.length > 0)
    routeTube(root, launch, Math.max(22, Math.min(200, samples.length * 2)), 0.039);
}

function markers(root: Group, layout: FlightOverviewLayout): void {
  const pin = new SphereGeometry(0.096, 14, 10);
  const pointer = new TorusGeometry(0.17, 0.018, 6, 26);
  for (const chapter of layout.markers) {
    const bright = new MeshBasicMaterial({
      color: chapter.tone,
      toneMapped: false,
      depthTest: false,
    });
    const pearl = new Mesh(pin, bright);
    pearl.position.copy(chapter.position);
    pearl.renderOrder = 14;
    root.add(pearl);
    const ring = new Mesh(pointer, bright);
    ring.position.copy(chapter.position);
    ring.renderOrder = 14;
    root.add(ring);
  }
}

function studioFloor(root: Group): CanvasTexture | undefined {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 160;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const g = ctx.createRadialGradient(80, 80, 0, 80, 80, 80);
  g.addColorStop(0, "rgba(0,12,28,0.87)");
  g.addColorStop(0.42, "rgba(2,13,30,0.65)");
  g.addColorStop(0.75, "rgba(2,16,34,0.27)");
  g.addColorStop(1, "rgba(2,16,34,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 160, 160);
  const shadowMap = new CanvasTexture(canvas);
  const shadow = new Mesh(
    new PlaneGeometry(24, 15),
    new MeshBasicMaterial({
      map: shadowMap,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, -1.04, 0.1);
  root.add(shadow);
  return shadowMap;
}

function lighting(scene: Scene): void {
  scene.fog = new Fog(0x131e31, 35, 66);
  const key = new DirectionalLight(0xffe6c0, 2.8);
  key.position.set(-1.6, 11, 6);
  const fill = new DirectionalLight(0x77b7e5, 1.56);
  fill.position.set(1, 4, -9);
  scene.add(
    key,
    fill,
    new HemisphereLight(0xb3e6fa, 0x504034, 1.48),
    new AmbientLight(0x8a9abb, 0.37),
  );
}

function hasGeometry(node: Object3D): node is Mesh | LineSegments | Points {
  return node instanceof Mesh || node instanceof LineSegments || node instanceof Points;
}

export interface FlightOverviewOptions {
  scenery: LaunchSceneId;
  launcher: string;
  labels?: ReadonlyMap<OverviewChapterId, HTMLElement>;
}

export interface FlightOverviewView {
  reset(): void;
  zoom(factor: number): void;
  dispose(): void;
}

function createOrbit(canvas: HTMLCanvasElement, height: number) {
  const camera = new OrthographicCamera(-12, 12, 6, -6, 0.04, 125);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.enablePan = true;
  controls.screenSpacePanning = true;
  controls.minZoom = 0.58;
  controls.maxZoom = 3.85;
  controls.maxPolarAngle = Math.PI * 0.52;
  controls.listenToKeyEvents(canvas);
  const focusY = Math.max(1.7, height * 0.4);
  controls.target.set(0, focusY, -0.15);
  camera.position.set(5.0, 10.05 + focusY, 23.4);
  controls.update();
  controls.saveState();
  return { camera, controls };
}

function createLabels(
  canvas: HTMLCanvasElement,
  camera: OrthographicCamera,
  layout: FlightOverviewLayout,
  labelNodes: FlightOverviewOptions["labels"],
) {
  const projected = new Vector3();
  return (): void => {
    if (!labelNodes) return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    camera.updateMatrixWorld();
    for (const entry of layout.markers) {
      const label = labelNodes.get(entry.id);
      if (!label) continue;
      projected.copy(entry.position).project(camera);
      const x = (projected.x * 0.5 + 0.5) * width;
      const y = (0.5 - projected.y * 0.5) * height;
      label.hidden = Math.abs(projected.x) > 0.97 || Math.abs(projected.y) > 0.96;
      label.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-125%)`;
    }
  };
}

export function mountFlightOverview(
  canvas: HTMLCanvasElement,
  route: CinematicRoute,
  options: FlightOverviewOptions,
): FlightOverviewView {
  const scene = new Scene();
  const world = new Group();
  lighting(scene);
  scene.add(world);
  const layout = createFlightOverviewLayout(route);
  const renderer = new WebGLRenderer({
    canvas,
    antialias: !isCompactCanvas(canvas),
    alpha: true,
    powerPreference: "low-power",
  });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  addOverviewDiorama(world, layout, options.scenery, options.launcher, route.impact);
  addOverviewWeather(world, layout);
  routeLine(world, layout);
  markers(world, layout);
  const texture = studioFloor(world);
  const { camera, controls } = createOrbit(canvas, layout.height);
  const labelFrame = createLabels(canvas, camera, layout, options.labels);
  const loop = visibleFrames(canvas, () => {
    const moving = controls.update();
    renderer.render(scene, camera);
    labelFrame();
    return moving ? 0 : undefined;
  });
  function resize(): void {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    const aspect = width / height;
    const frameHeight = Math.max(10.0, 20.65 / aspect);
    camera.left = (-frameHeight * aspect) / 2;
    camera.right = (frameHeight * aspect) / 2;
    camera.top = frameHeight / 2;
    camera.bottom = -frameHeight / 2;
    camera.updateProjectionMatrix();
    fitRenderBuffer(renderer, canvas);
    loop.wake();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  controls.addEventListener("change", loop.wake);
  resize();

  function zoom(factor: number): void {
    camera.zoom = Math.max(controls.minZoom, Math.min(controls.maxZoom, camera.zoom * factor));
    camera.updateProjectionMatrix();
    controls.update();
    loop.wake();
  }
  function dispose(): void {
    observer.disconnect();
    controls.removeEventListener("change", loop.wake);
    controls.dispose();
    loop.dispose();
    world.traverse((node) => {
      if (!hasGeometry(node)) return;
      disposeGeometry(node.geometry);
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      materials.forEach((material) => {
        material.dispose();
      });
    });
    texture?.dispose();
    releaseRenderer(renderer, canvas);
  }

  return {
    reset() {
      // OrbitControls retains damped drag inertia across reset; drain it first.
      controls.enableDamping = false;
      controls.reset();
      controls.reset();
      controls.enableDamping = true;
      loop.wake();
    },
    zoom,
    dispose,
  };
}

function disposeGeometry(geometry: BufferGeometry): void {
  geometry.dispose();
}
