/** A dedicated 3D viewing seat for observers, with eyewear fitted to the actual rig. */
import { releaseRenderer } from "./releaseRenderer";
import {
  ACESFilmicToneMapping,
  AmbientLight,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Fog,
  Group,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  TorusGeometry,
  WebGLRenderer,
  type Object3D,
  type Material,
} from "three";
import { loadGopher, loadStarterGopher, type GopherModel } from "./gopherModel";
import { attachObserverGlasses } from "./observerGlasses";
import { nextTurntableBlinkMs, turntableBlink } from "./turntableReactions";
import { fitRenderBuffer, isCompactCanvas } from "./renderBudget";
import { visibleFrames } from "./visibleFrames";

type State = "loading" | "ready" | "unavailable";
function buildObserverArt() {
  const scene = new Scene();
  scene.background = new Color(0x15282c);
  scene.fog = new Fog(0x15282c, 4, 11);
  const camera = new PerspectiveCamera(33, 1, 0.06, 22);
  camera.position.set(0.14, 1.02, 2.68);
  camera.lookAt(0, 0.59, 0);
  const art = new Group();
  scene.add(art);
  const floor = new Mesh(
    new PlaneGeometry(22, 22),
    new MeshStandardMaterial({ color: 0x172c30, roughness: 0.85 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.033;
  art.add(floor);
  const plinth = new Mesh(
    new CylinderGeometry(0.56, 0.65, 0.12, 64),
    new MeshStandardMaterial({
      color: 0x304246,
      roughness: 0.66,
      metalness: 0.24,
    }),
  );
  plinth.position.y = 0.04;
  art.add(plinth);
  const trim = new Mesh(
    new TorusGeometry(0.55, 0.013, 9, 64),
    new MeshStandardMaterial({
      color: 0xc18e51,
      roughness: 0.42,
      metalness: 0.46,
    }),
  );
  trim.position.y = 0.093;
  trim.rotation.x = -Math.PI / 2;
  art.add(trim);
  const key = new DirectionalLight(0xffe4bd, 2.5);
  key.position.set(-2, 3.1, 3.9);
  const rim = new DirectionalLight(0x8dcfe8, 1.55);
  rim.position.set(1.8, 2.15, -3.2);
  scene.add(new AmbientLight(0xc5ddda, 1.3), key, rim);
  return { scene, camera, art };
}

function isMesh(value: Object3D): value is Mesh {
  return value instanceof Mesh;
}

function disposeMeshes(group: Object3D): void {
  const released = new Set<Material>();
  group.traverse((part) => {
    if (!isMesh(part)) return;
    part.geometry.dispose();
    const materials = Array.isArray(part.material) ? part.material : [part.material];
    for (const material of materials) {
      if (!released.has(material)) material.dispose();
      released.add(material);
    }
  });
}

export function mountObserverStage(
  canvas: HTMLCanvasElement,
  status: (next: State) => void,
): () => void {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: !isCompactCanvas(canvas),
    powerPreference: "low-power",
  });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  const { scene, camera, art } = buildObserverArt();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let actor: GopherModel | undefined;
  let glasses: Group | undefined;
  let since: number | undefined;
  let disposed = false;

  const loop = visibleFrames(canvas, draw);
  reduced.addEventListener("change", loop.wake);
  const resize = new ResizeObserver(() => {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    fitRenderBuffer(renderer, canvas);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    loop.wake();
  });
  resize.observe(canvas);

  function draw(now: number): number | undefined {
    if (disposed || !actor) return;
    since ??= now;
    const age = (now - since) / 1000;
    const blink = reduced.matches ? undefined : turntableBlink(3, age);
    actor.pose("Idle", 0.19, undefined, blink);
    actor.root.rotation.y = 0.06;
    renderer.render(scene, camera);
    if (canvas.dataset.observerGlasses !== "3d") {
      canvas.dataset.observerGlasses = "3d";
      status("ready");
    }
    if (reduced.matches) return;
    return blink === undefined ? nextTurntableBlinkMs(3, age) : 0;
  }

  const load = isCompactCanvas(canvas) ? loadStarterGopher : loadGopher;
  void load("classic")
    .then((model) => {
      if (disposed) {
        model.dispose();
        return;
      }
      actor = model;
      actor.pose("Idle", 0.19);
      glasses = attachObserverGlasses(actor.root);
      actor.root.position.y = 0.1;
      scene.add(actor.root);
      loop.wake();
    })
    .catch((error: unknown) => {
      if (disposed) return;
      console.warn("Observer preview unavailable", error);
      status("unavailable");
    });

  function lost(): void {
    loop.dispose();
    status("unavailable");
  }
  canvas.addEventListener("webglcontextlost", lost);

  return () => {
    disposed = true;
    canvas.removeEventListener("webglcontextlost", lost);
    loop.dispose();
    resize.disconnect();
    reduced.removeEventListener("change", loop.wake);
    actor?.dispose();
    if (glasses) disposeMeshes(glasses);
    disposeMeshes(art);
    releaseRenderer(renderer, canvas);
  };
}
