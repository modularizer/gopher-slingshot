/** Offline, event-driven Three.js aiming globe with projected HTML labels. */
import type { GeoPoint } from "@gopher/engine";
import {
  Color,
  DirectionalLight,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  Spherical,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { aimGlobeArc } from "./aimGlobeGeometry";
import { fitRenderBuffer } from "./gopher/renderBudget";
import { releaseRenderer } from "./gopher/releaseRenderer";
import { earthTexture } from "./matchGlobeTexture";

type Direction = "origin" | "target";
const radius = 1;
const initialDistance = 3.4;

function placeMarker(point: Vector3, color: string) {
  const geometry = new SphereGeometry(0.025, 16, 12);
  const material = new MeshBasicMaterial({ color });
  const mesh = new Mesh(geometry, material);
  mesh.position.copy(point).multiplyScalar(1.012);
  return mesh;
}

export function createAimGlobe(
  canvas: HTMLCanvasElement,
  labels: Record<Direction, HTMLSpanElement>,
  origin: GeoPoint,
  destination: GeoPoint,
) {
  const texture = earthTexture();
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: "low-power",
    });
  } catch (error) {
    texture.dispose();
    throw error;
  }
  renderer.setClearColor(0x000000, 0);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const globe = new Mesh(
    new SphereGeometry(radius, 72, 48),
    new MeshStandardMaterial({ map: texture, roughness: 0.96, metalness: 0 }),
  );
  const scene = new Scene();
  scene.add(globe, new HemisphereLight("#cde4fd", "#497170", 1.8));
  const sun = new DirectionalLight("#fff0d9", 1.85);
  const { start, end, samples } = aimGlobeArc(origin, destination);
  const startMarker = placeMarker(start, "#79f6c0");
  const endMarker = placeMarker(end, "#ffbd73");
  const route = new InstancedMesh(
    new SphereGeometry(0.0105, 9, 6),
    new MeshBasicMaterial({ color: new Color("#ddffdb") }),
    samples.length,
  );
  const dot = new Object3D();
  samples.forEach((point, index) => {
    dot.position.copy(point).multiplyScalar(1.009);
    dot.updateMatrix();
    route.setMatrixAt(index, dot.matrix);
  });
  route.visible = false;
  scene.add(sun, startMarker, endMarker, route);

  const camera = new PerspectiveCamera(37, 1, 0.03, 20);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minDistance = 1.42;
  controls.maxDistance = 8;
  controls.rotateSpeed = 0.78;
  controls.zoomSpeed = 0.75;
  const spherical = new Spherical();
  const nudge = new Vector3();
  const at = new Vector3();
  function draw(): void {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width <= 0 || height <= 0) return;
    const zoom = camera.position.length();
    sun.position.copy(camera.position).addScaledVector(new Vector3(-0.6, 1, 0.25), zoom);
    renderer.render(scene, camera);
    const originLabelY = updateLabel("origin", start, width, height);
    updateLabel("target", end, width, height, originLabelY);
  }

  function updateLabel(
    direction: Direction,
    position: Vector3,
    width: number,
    height: number,
    otherY?: number,
  ): number | undefined {
    const label = labels[direction];
    const facing = position.dot(camera.position) > 1.005;
    at.copy(position).multiplyScalar(1.035).project(camera);
    // Don't expose marker labels projected behind the Earth or outside a zoomed-in viewport.
    label.hidden = !facing || Math.abs(at.x) > 0.99 || Math.abs(at.y) > 0.99;
    if (label.hidden) return undefined;
    const x = Math.max(52, Math.min(width - 52, ((at.x + 1) * width) / 2));
    const y = ((1 - at.y) * height) / 2;
    const avoidOverlap = otherY !== undefined && Math.abs(otherY - y) < 42;
    const labelY = Math.max(25, Math.min(height - 12, y + (avoidOverlap ? 31 : -13)));
    label.style.left = `${x.toFixed(1)}px`;
    label.style.top = `${labelY.toFixed(1)}px`;
    return y;
  }

  function resize(): void {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width <= 0 || height <= 0) return;
    fitRenderBuffer(renderer, canvas);
    camera.aspect = width / height;
    // Keep the globe fully visible in portrait layouts, rather than cropping the sides.
    camera.fov = (2 * Math.atan(0.335 / Math.min(1, camera.aspect)) * 180) / Math.PI;
    camera.updateProjectionMatrix();
    draw();
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  controls.addEventListener("change", draw);
  const frame = start.clone().add(end);
  if (frame.lengthSq() < 1e-4) frame.copy(start);
  camera.position.copy(frame.normalize().multiplyScalar(initialDistance));
  controls.update();
  resize();

  function focus(direction: Direction): void {
    camera.position.copy(direction === "origin" ? start : end).multiplyScalar(initialDistance);
    controls.update();
    draw();
  }

  function onKey(event: KeyboardEvent): void {
    let changed = true;
    spherical.setFromVector3(camera.position);
    switch (event.key) {
      case "ArrowLeft":
        spherical.theta -= 0.16;
        break;
      case "ArrowRight":
        spherical.theta += 0.16;
        break;
      case "ArrowUp":
        spherical.phi -= 0.16;
        break;
      case "ArrowDown":
        spherical.phi += 0.16;
        break;
      case "+":
      case "=":
        spherical.radius *= 0.87;
        break;
      case "-":
        spherical.radius /= 0.87;
        break;
      default:
        changed = false;
    }
    if (!changed) return;
    event.preventDefault();
    event.stopPropagation();
    spherical.makeSafe();
    spherical.radius = Math.max(
      controls.minDistance,
      Math.min(controls.maxDistance, spherical.radius),
    );
    camera.position.copy(nudge.setFromSpherical(spherical));
    controls.update();
    draw();
  }

  canvas.addEventListener("keydown", onKey);
  return {
    focus,
    reveal(visible: boolean) {
      route.visible = visible;
      draw();
    },
    dispose() {
      canvas.removeEventListener("keydown", onKey);
      observer.disconnect();
      controls.removeEventListener("change", draw);
      controls.dispose();
      for (const object of [globe, startMarker, endMarker, route]) {
        object.geometry.dispose();
        object.material.dispose();
      }
      route.dispose();
      texture.dispose();
      releaseRenderer(renderer, canvas);
    },
  };
}
