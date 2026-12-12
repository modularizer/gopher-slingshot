/** The only script inside an opaque-origin, network-denied pack preview. */
import {
  ACESFilmicToneMapping,
  Box3,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  PerspectiveCamera,
  PropertyBinding,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { PackEntry } from "../../../../packages/asset-packs/format";

type PreviewInput = { asset: ArrayBuffer; rig?: ArrayBuffer; entry: PackEntry };
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const mounts = { head: "Head", chest: "Chest", "left-paw": "Forearm.L", "right-paw": "Forearm.R" };
const cap = 8 * 1024 * 1024;

function validInput(value: unknown): value is PreviewInput {
  return (
    !!value &&
    typeof value === "object" &&
    "asset" in value &&
    value.asset instanceof ArrayBuffer &&
    value.asset.byteLength <= cap &&
    "entry" in value
  );
}

async function model(input: PreviewInput): Promise<Group> {
  const root = new Group();
  const { scene: asset } = await loader.parseAsync(input.asset, "");
  const { entry } = input;
  if (!input.rig || input.rig.byteLength > cap) return root.add(asset);
  const { scene: rig } = await loader.parseAsync(input.rig, "");
  root.add(rig);
  if (!("transform" in entry)) return root.add(asset);
  const pose = entry.transform;
  asset.position.set(...pose.position);
  asset.rotation.set(...pose.rotation);
  asset.scale.setScalar(pose.scale);
  const name = pose.mount === "ground" ? undefined : mounts[pose.mount];
  const anchor = name ? rig.getObjectByName(PropertyBinding.sanitizeNodeName(name)) : root;
  (anchor ?? root).add(asset);
  return root;
}

async function draw(input: PreviewInput): Promise<void> {
  const canvas = document.querySelector("canvas");
  if (!canvas) throw Error("No viewer canvas.");
  const root = await model(input);
  const bounds = new Box3().setFromObject(root);
  const center = bounds.getCenter(new Vector3());
  const size = bounds.getSize(new Vector3());
  const longest = Math.max(...size.toArray());
  if (!(longest > 0) || !Number.isFinite(longest) || !center.toArray().every(Number.isFinite))
    throw Error("Cannot frame this model.");
  const normalized = new Group();
  normalized.scale.setScalar(1 / longest);
  root.position.sub(center);
  normalized.add(root);
  const scene = new Scene();
  scene.background = new Color(0x213829);
  scene.add(normalized, new HemisphereLight(0xffe2bd, 0x7894a7, 2.4));
  const key = new DirectionalLight(0xffe9ce, 3.1);
  key.position.set(-2, 4, 4);
  scene.add(key);
  const camera = new PerspectiveCamera(34, 1, 0.01, 20);
  camera.position.set(1.22, 0.72, 2.15);
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.toneMapping = ACESFilmicToneMapping;
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minDistance = 0.85;
  controls.maxDistance = 4;
  controls.update();
  const paint = () => {
    renderer.render(scene, camera);
  };
  controls.addEventListener("change", paint);
  const resize = (): void => {
    camera.aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    camera.updateProjectionMatrix();
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    paint();
  };
  window.addEventListener("resize", resize);
  resize();
}

window.addEventListener(
  "message",
  (event: MessageEvent<unknown>) => {
    const port = event.ports[0];
    if (event.source !== window.parent || !port || !validInput(event.data)) return;
    void draw(event.data).then(
      () => {
        port.postMessage("ready");
      },
      () => {
        port.postMessage("failed");
      },
    );
  },
  { once: true },
);
