/** Near misses and a small modeled destination for the illustrative flight. */
import {
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  type PerspectiveCamera,
  type Scene,
  SphereGeometry,
  Vector3,
  type BufferGeometry as Geometry,
  type Material,
} from "three";
import { cinemaRandom, fade, type CinematicRoute } from "./cinematicFlight";
import { districtName } from "./replayArrivalPhoto";
import type { WildTerrain } from "./wildLandingTerrain";
import { oceanLandingImpact } from "./oceanLandingImpact";
import { impactDust } from "./cinematicImpactDust";

function material(color: number): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness: 0.86 });
}

function piece(
  root: Object3D,
  geometry: Geometry,
  paint: Material,
  x: number,
  y: number,
  z: number,
): Mesh {
  const mesh = new Mesh(geometry, paint);
  mesh.position.set(x, y, z);
  root.add(mesh);
  return mesh;
}

function plane(root: Scene): Group {
  const shape = new Group();
  shape.name = "Passing commuter plane";
  root.add(shape);
  const white = material(0xdde6ed);
  const blue = material(0x263a61);
  const silver = material(0x8ba0b4);
  const gold = new MeshBasicMaterial({ color: 0xffcf81 });
  const body = piece(shape, new CylinderGeometry(0.2, 0.2, 2.85, 12), white, 0, 0, 0);
  body.rotation.x = Math.PI / 2;
  piece(shape, new SphereGeometry(0.22, 12, 8), white, 0, 0, -1.42).scale.z = 1.42;
  const tail = piece(shape, new ConeGeometry(0.2, 0.62, 12), white, 0, 0, 1.68);
  tail.rotation.x = Math.PI / 2;
  piece(shape, new BoxGeometry(0.07, 0.57, 0.54), blue, 0, 0.28, 1.4).rotation.x = 0.33;
  piece(shape, new BoxGeometry(1.0, 0.055, 0.34), silver, 0, 0.1, 1.35);
  for (const side of [-1, 1]) {
    piece(shape, new BoxGeometry(1.78, 0.067, 0.66), silver, side * 0.91, -0.08, 0.1).rotation.y =
      -side * 0.24;
    piece(shape, new BoxGeometry(0.14, 0.1, 0.4), blue, side * 1.8, -0.076, 0.28);
    piece(shape, new SphereGeometry(0.052, 8, 6), gold, side * 1.86, -0.05, 0.16);
    for (let i = 0; i < 8; i++) {
      piece(shape, new BoxGeometry(0.025, 0.06, 0.09), blue, side * 0.192, 0.056, -1.05 + i * 0.23);
    }
  }
  shape.scale.setScalar(1.3);
  return shape;
}

function makeWing(side: number): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new Float32BufferAttribute([0, 0, -0.08, side * 0.4, 0.05, 0.15, side * 0.19, -0.005, 0.25], 3),
  );
  geometry.computeVertexNormals();
  return geometry;
}

function birds(root: Scene) {
  const paint = new MeshStandardMaterial({
    color: 0x273345,
    side: DoubleSide,
    roughness: 0.94,
  });
  const left = makeWing(-1);
  const right = makeWing(1);
  const body = new IcosahedronGeometry(0.082, 0);
  return Array.from({ length: 7 }, (_, index) => {
    const bird = new Group();
    bird.name = "Bird";
    root.add(bird);
    piece(bird, body, paint, 0, 0, 0).scale.set(0.7, 0.65, 2.1);
    const l = piece(bird, left, paint, -0.025, 0, 0);
    const r = piece(bird, right, paint, 0.025, 0, 0);
    return { bird, l, r, index };
  });
}

function trees(root: Group, landing: Vector3): void {
  const random = cinemaRandom(8831);
  const bark = material(0x584631);
  const green = [material(0x496c43), material(0x628444), material(0x788952)];
  const trunk = new CylinderGeometry(0.13, 0.22, 1.6, 7);
  const leaves = new IcosahedronGeometry(0.83, 1);
  for (let i = 0; i < 32; i++) {
    const x = landing.x + (i % 2 ? 1 : -1) * (4.7 + random() * 22);
    const z = landing.z + 2 + random() * 39;
    const height = 1.0 + random() * 0.8;
    piece(root, trunk, bark, x, height * 0.8, z).scale.y = height;
    const tone = green[i % 3];
    if (!tone) continue;
    piece(root, leaves, tone, x, height * 1.7, z).scale.set(height, height * 1.04, height);
    piece(root, leaves, tone, x + 0.35, height * 2.15, z + 0.15).scale.setScalar(height * 0.68);
  }
}

function cityBlock(
  root: Group,
  paint: MeshStandardMaterial,
  x: number,
  z: number,
  height: number,
  width: number,
): void {
  piece(root, new BoxGeometry(width, height, width * 0.83), paint, x, height / 2, z);
  const roofing = material(0x636467);
  const window = new MeshBasicMaterial({ color: 0xe0bb7d });
  piece(root, new BoxGeometry(width + 0.1, 0.12, width * 0.83 + 0.1), roofing, x, height - 0.06, z);
  const band = new BoxGeometry(width * 0.74, 0.13, 0.026);
  for (let level = 0.62; level < height - 0.55; level += 0.67)
    piece(root, band, window, x, level, z + width * 0.417);
}

function localDestination(scene: Scene, route: CinematicRoute): Group {
  const at = route.touchdown;
  const root = new Group();
  if (Math.abs(at.z) < 8 && route.impact === "ground") return root;
  if (route.impact === "building") cityBlock(root, material(0xa58b77), at.x, at.z, 3.2, 2.7);
  else
    piece(root, new CircleGeometry(12, 40), material(0x777a46), at.x, -0.026, at.z).rotation.x =
      -Math.PI / 2;
  scene.add(root);
  return root;
}

function destination(scene: Scene, route: CinematicRoute): Group {
  const root = new Group();
  const at = route.touchdown;
  if (Math.abs(at.z) < 16) return localDestination(scene, route);
  const lawn = material(0x808956);
  const disk = piece(root, new CircleGeometry(60, 56), lawn, at.x, -0.018, at.z + 12);
  disk.rotation.x = -Math.PI / 2;
  const road = material(0x75665c);
  const paint = material(0xc9af86);
  for (const offset of [-10, -6, 6, 10]) {
    piece(root, new BoxGeometry(1.36, 0.04, 40), road, at.x + offset, 0.005, at.z - 6);
    piece(root, new BoxGeometry(0.07, 0.009, 40), paint, at.x + offset, 0.031, at.z - 6);
  }
  const paints = [material(0x9b7970), material(0x989aa4), material(0xc2a282), material(0x7e8794)];
  const random = cinemaRandom(558);
  for (let row = 0; row < 6; row++) {
    for (let col = -4; col <= 4; col++) {
      if (Math.abs(col) < 2 && row < 2) continue;
      const tone = paints[(row + Math.abs(col)) % paints.length];
      if (!tone) continue;
      const h = 1.8 + random() * 7.2;
      cityBlock(
        root,
        tone,
        at.x + col * 5.2 + (random() - 0.5) * 0.8,
        at.z - 2.4 - row * 6.0,
        h,
        2.1 + random() * 2.0,
      );
    }
  }
  if (route.impact === "building") {
    cityBlock(root, material(0xa58b77), at.x, at.z, 3.2, 4.05);
    const trim = material(0x929caa);
    for (const side of [-1, 1]) {
      piece(root, new BoxGeometry(0.095, 0.14, 3.36), trim, at.x + side * 2.03, 3.2, at.z);
    }
    piece(root, new BoxGeometry(3.96, 0.14, 0.09), trim, at.x, 3.2, at.z - 1.66);
    piece(root, new BoxGeometry(0.65, 0.32, 0.85), trim, at.x + 1.32, 3.26, at.z - 0.86);
  }
  trees(root, at);
  root.visible = false;
  scene.add(root);
  return root;
}

const terrainColor: Record<WildTerrain, number> = {
  ocean: 0x336c84,
  forest: 0x4f6152,
  dry: 0xa08161,
  open: 0x7d884f,
  mountain: 0x746e65,
  snow: 0xb6c5c9,
};

function naturalSurface(scene: Scene, route: CinematicRoute, terrain: WildTerrain): Group {
  const root = new Group();
  const at = route.touchdown;
  const ground = piece(
    root,
    new CircleGeometry(97, 48),
    material(terrainColor[terrain]),
    at.x,
    0,
    at.z,
  );
  ground.rotation.x = -Math.PI / 2;
  root.visible = false;
  scene.add(root);
  return root;
}

function climbGrove(scene: Scene, route: CinematicRoute): Group | undefined {
  if (route.passes.treetops === undefined) return;
  const root = new Group();
  root.name = "Launch treetops";
  const start = new Vector3();
  const tangent = new Vector3();
  route.sample(0, start, tangent);
  const random = cinemaRandom(4211);
  const bark = material(0x524530);
  const foliage = material(0x426545);
  const trunk = new CylinderGeometry(0.13, 0.22, 1.9, 6);
  const crown = new ConeGeometry(0.93, 2.15, 7);
  for (let i = 0; i < 9; i++) {
    const side = i % 2 ? -1 : 1;
    const x = start.x + side * (2.9 + random() * 7);
    const z = start.z + 0.6 - random() * 13;
    const size = 0.68 + random() * 0.55;
    piece(root, trunk, bark, x, 0.92 * size, z).scale.setScalar(size);
    piece(root, crown, foliage, x, 2.46 * size, z).scale.setScalar(size);
  }
  scene.add(root);
  return root;
}

function passSeconds(route: CinematicRoute, pathTime: number | undefined): number {
  return pathTime === undefined ? Infinity : route.playbackTime(pathTime);
}

/** Keep close passes readable in film time even when the physical source crosses a layer quickly. */
export function cinematicApproach(scene: Scene, route: CinematicRoute, terrain?: WildTerrain) {
  const district = terrain ? naturalSurface(scene, route, terrain) : destination(scene, route);
  district.name = districtName;
  const commuter = route.passes.plane === undefined ? undefined : plane(scene);
  const flock = route.passes.birds === undefined ? [] : birds(scene);
  const grove = climbGrove(scene, route);
  const impact =
    terrain === "ocean"
      ? oceanLandingImpact(scene, route.touchdown)
      : impactDust(scene, route.touchdown);
  const planeAt = passSeconds(route, route.passes.plane);
  const birdsAt = passSeconds(route, route.passes.birds);
  const treesAt = passSeconds(route, route.passes.treetops);
  const forward = new Vector3();
  const across = new Vector3();
  const up = new Vector3();
  const travel = new Vector3();

  function passes(seconds: number, subject: Vector3, camera: PerspectiveCamera): void {
    camera.getWorldDirection(forward);
    across.set(1, 0, 0).applyQuaternion(camera.quaternion);
    up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    if (commuter) {
      const t = seconds - planeAt;
      commuter.visible = Math.abs(t) < 0.58;
      if (commuter.visible) {
        commuter.position
          .copy(subject)
          .addScaledVector(forward, 5.2 + t * 1.3)
          .addScaledVector(across, 0.32 - t * 6.7)
          .addScaledVector(up, 0.78 - t * 0.19);
        travel.copy(across).multiplyScalar(-1).addScaledVector(forward, 0.45);
        commuter.rotation.set(0.07, Math.atan2(-travel.x, -travel.z), 0.08);
      }
    }
    flock.forEach(({ bird, l, r, index }) => {
      const t = seconds - birdsAt;
      bird.visible = t > -0.34 && t < 0.62;
      if (!bird.visible) return;
      const order = index - 3;
      bird.position
        .copy(subject)
        .addScaledVector(forward, 3.5 + Math.abs(order) * 0.42)
        .addScaledVector(across, -0.8 + t * 3.1 + order * 0.43)
        .addScaledVector(up, 0.58 + 0.24 * order + 0.13 * Math.sin(t * 6 + index));
      travel.copy(across).addScaledVector(forward, 0.52);
      bird.rotation.y = Math.atan2(-travel.x, -travel.z);
      const flap = Math.sin(t * 17 + index * 0.8) * 0.85;
      l.rotation.z = flap;
      r.rotation.z = -flap;
    });
  }

  return (seconds: number, subject: Vector3, camera: PerspectiveCamera): void => {
    district.visible = seconds > route.apex && route.altitude(seconds) < 18;
    const playback = route.playbackTime(seconds);
    if (grove) {
      const t = playback - treesAt;
      const blend = 1 - fade(0.15, 0.9, t);
      grove.visible = t < 0.9 && seconds <= route.apex;
      grove.scale.y = 0.12 + blend * 0.88;
    }
    if (seconds <= route.apex) passes(playback, subject, camera);
    else {
      if (commuter) commuter.visible = false;
      for (const { bird } of flock) bird.visible = false;
    }
    impact(seconds);
  };
}
