/** Development-only renderer for the static goal icons; all wearables use the actual game mesh. */
import {
  ACESFilmicToneMapping,
  AmbientLight,
  Box3,
  DirectionalLight,
  type Group,
  OrthographicCamera,
  PMREMGenerator,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { achievementCatalog } from "../src/playerProgress/achievements";
import { rewardMesh } from "../src/gopher/rewardGear";
import { disposeTurntableArt } from "../src/gopher/disposeTurntableArt";

const tile = 96;
const columns = 8;

function fitCamera(camera: OrthographicCamera, mesh: Group): void {
  const bounds = new Box3().setFromObject(mesh);
  const center = bounds.getCenter(new Vector3());
  const span = bounds.getSize(new Vector3());
  const size = Math.max(span.x, span.y, span.z);
  camera.zoom = 1.66 / size;
  camera.position.copy(center).add(new Vector3(1.6, 1.9, 7).multiplyScalar(size));
  camera.lookAt(center);
  camera.updateProjectionMatrix();
}

function light(color: number, power: number, position: [number, number, number]) {
  const source = new DirectionalLight(color, power);
  source.position.set(...position);
  return source;
}

/** Return a WebP sprite sheet and a versioned layout for the exact tile positions. */
export function renderGoalRewardAtlas() {
  const ids = achievementCatalog.map(({ id }) => id);
  const rows = Math.ceil(ids.length / columns);
  const atlas = document.createElement("canvas");
  atlas.width = columns * tile;
  atlas.height = rows * tile;
  const ctx = atlas.getContext("2d");
  if (!ctx) throw new Error("Could not create the goal reward sheet");
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 0);
  renderer.setSize(tile, tile, false);
  renderer.toneMapping = ACESFilmicToneMapping;
  const scene = new Scene();
  const room = new RoomEnvironment();
  const maps = new PMREMGenerator(renderer);
  const env = maps.fromScene(room, 0.04);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.8;
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.001, 100);
  scene.add(
    new AmbientLight(0xf2f7ff, 0.75),
    light(0xffedd6, 2.6, [-4, 6, 7]),
    light(0xccf0ff, 1.2, [1, 3, -4]),
  );
  try {
    for (const [i, id] of ids.entries()) {
      const mesh = rewardMesh(id);
      scene.add(mesh);
      fitCamera(camera, mesh);
      renderer.render(scene, camera);
      ctx.drawImage(renderer.domElement, (i % columns) * tile, Math.floor(i / columns) * tile);
      scene.remove(mesh);
      disposeTurntableArt(mesh);
    }
    return { image: atlas.toDataURL("image/webp", 0.92), layout: { columns, rows, ids } };
  } finally {
    room.dispose();
    env.dispose();
    maps.dispose();
    renderer.dispose();
  }
}
