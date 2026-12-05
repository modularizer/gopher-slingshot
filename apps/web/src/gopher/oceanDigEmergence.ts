/** Seabed breach, underwater paddle and surface handoff for ocean-bound tunnel shots. */
import {
  BackSide,
  BufferGeometry,
  Color,
  DoubleSide,
  Euler,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  RingGeometry,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type PerspectiveCamera,
} from "three";
import { tunnelFade, type TunnelRoute } from "./cinematicTunnelPath";
import { createDigSubmersion } from "./oceanDigSubmersion";
import type { GopherModel } from "./gopherModel";
import { districtName } from "./replayArrivalPhoto";
export const oceanDigBreachSeconds = 6.08;
export const oceanDigSurfaceSeconds = 8.42;
const depth = 3.65;
const opacity = () => ({ value: 1 });
/** The underwater path starts at exactly the original tunnel's sampled position and speed. */
export function oceanDigRoute(route: TunnelRoute) {
  const waterline = route.surface + depth;
  const start = new Vector3();
  const velocity = new Vector3();
  route.sample(oceanDigBreachSeconds, start, velocity);
  const finish = new Vector3(route.exit.x + 0.22, waterline - 0.29, route.exit.z - 1.38);
  const touchdown = finish.clone().setY(waterline + 0.19);
  const duration = oceanDigSurfaceSeconds - oceanDigBreachSeconds;
  return {
    waterline,
    touchdown,
    sample(seconds: number, point: Vector3, tangent?: Vector3): Vector3 {
      if (seconds <= oceanDigBreachSeconds) return route.sample(seconds, point, tangent);
      const t = Math.min(1, (seconds - oceanDigBreachSeconds) / duration);
      const tt = t * t;
      const ttt = tt * t;
      const forward = 1 - Math.exp(-t * 12);
      const settle = t * t * (3 - 2 * t);
      const rem = 1 - settle;
      const initial = (duration / 12) * forward * rem;
      const broad = velocity.y * duration * (ttt - 2 * tt + t);
      point.copy(start).lerp(finish, settle);
      point.x += velocity.x * initial + Math.sin(t * Math.PI) ** 2 * 0.31;
      point.y += broad * (1 - t);
      point.z += velocity.z * initial;
      if (tangent) {
        const ds = 6 * t * (1 - t);
        const di = duration * (Math.exp(-t * 12) * rem - (forward * ds) / 12);
        tangent
          .copy(finish)
          .sub(start)
          .multiplyScalar(ds / duration);
        tangent.x += (velocity.x * di + Math.PI * 0.31 * Math.sin(2 * Math.PI * t)) / duration;
        tangent.y += velocity.y * ((3 * tt - 4 * t + 1) * (1 - t) - (ttt - 2 * tt + t));
        tangent.z += (velocity.z * di) / duration;
      }
      return point;
    },
  };
}
function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function seabed(root: Group, route: TunnelRoute) {
  const positions: number[] = [];
  const angles = 64;
  const radii = [0, 0.19, 0.52, 1.1, 2.3, 4.6, 9, 22];
  const point = (ring: number, i: number): [number, number, number] => {
    const a = (i / angles) * Math.PI * 2;
    const rim = 0.92 + Math.cos(a * 5 + 0.8) * 0.13 + Math.sin(a * 11) * 0.062;
    const r = rim + (radii[ring] ?? 22);
    return [
      route.exit.x + Math.sin(a) * r,
      route.surface + 0.018 + Math.sin(a * 7 + r * 2) * 0.044 - (ring === 0 ? 0.085 : 0),
      route.exit.z + Math.cos(a) * r,
    ];
  };
  for (let j = 1; j < radii.length; j++)
    for (let i = 0; i < angles; i++) {
      const a = point(j - 1, i);
      const b = point(j - 1, i + 1);
      const c = point(j, i + 1);
      const d = point(j, i);
      positions.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  const rocks = new BufferGeometry();
  rocks.setAttribute("position", new Float32BufferAttribute(positions, 3));
  const clock = { value: 0 };
  const paint = new ShaderMaterial({
    uniforms: { time: clock, arrivalSceneryOpacity: opacity() },
    side: DoubleSide,
    transparent: true,
    vertexShader: `
      varying vec3 sandPoint; void main() {
      sandPoint = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `
      varying vec3 sandPoint; uniform float time, arrivalSceneryOpacity; void main() { vec2 p = sandPoint.xz; float grains = sin(p.x * 27. + sin(p.y * 32.)) * cos(p.y * 41.);
      float ground = sin(p.x * 5.1 - p.y * 8.2) * cos(p.y * 4.4 + p.x * 7.); float wave = abs(sin(p.x * 1.91 + p.y * 3.1 + cos(p.y * 2. - time * .65)) * sin(p.y * 2.5 - time * .7 + cos(p.x * 2.8)));
      float light = pow(1. - wave, 13.) * .19; vec3 tint = mix(vec3(.10,.14,.13),vec3(.27,.28,.20),ground * .47 + .53); tint += vec3(.25,.65,.74) * light + grains * .022;
      float mist = 1. - exp(-length(cameraPosition - sandPoint) * .081); gl_FragColor = vec4(mix(tint,vec3(.035,.28,.39),mist),arrivalSceneryOpacity);
      #include <colorspace_fragment>
      }`,
  });
  root.add(new Mesh(rocks, paint));
  const random = seeded(1208);
  const boulders = new InstancedMesh(
    new IcosahedronGeometry(1, 0),
    new MeshStandardMaterial({ color: 0xe3efd5, roughness: 0.96, flatShading: true }),
    59,
  );
  const transform = new Object3D();
  const tint = new Color();
  for (let i = 0; i < boulders.count; i++) {
    const angle = random() * Math.PI * 2;
    const r = i < 16 ? 0.94 + random() * 0.61 : 2 + random() * 7;
    const size = 0.12 + random() ** 2 * (i < 16 ? 0.22 : 0.48);
    transform.position.set(
      route.exit.x + Math.sin(angle) * r,
      route.surface + size * 0.12,
      route.exit.z + Math.cos(angle) * r,
    );
    transform.scale.set(size * 1.7, size * (0.62 + random()), size * 1.29);
    transform.rotation.set(random(), random() * 6, random() * 0.5);
    transform.updateMatrix();
    boulders.setMatrixAt(i, transform.matrix);
    boulders.setColorAt(i, tint.set(0x555c54).lerp(new Color(0x9b986b), random() * 0.8));
  }
  root.add(boulders);
  return (seconds: number) => {
    clock.value = seconds;
  };
}
function oceanSkin(root: Group, at: Vector3, waterline: number) {
  const clock = { value: 0 };
  const paint = new ShaderMaterial({
    side: DoubleSide,
    transparent: true,
    uniforms: { time: clock, waterline: { value: waterline }, arrivalSceneryOpacity: opacity() },
    vertexShader: `
      varying vec3 waterPoint; uniform float time;
      void main() { vec3 p = position; p.z += sin(p.x * 1.04 + p.y * .67 + time * 2.) * .045;
      p.z += cos(p.y * .9 - p.x * .64 - time * 1.4) * .034; vec4 w = modelMatrix * vec4(p,1.); waterPoint = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      varying vec3 waterPoint; uniform float time,waterline,arrivalSceneryOpacity; void main() { vec2 p = waterPoint.xz; vec3 cameraRay = normalize(cameraPosition - waterPoint);
      float rim = pow(1. - clamp(abs(cameraRay.y),0.,1.),4.); float lamina = sin(p.x*.76 + p.y*.91 - time*1.75) + sin(p.x*1.33 - p.y*.18 + time*1.88)*.70
      + cos(p.y*2.16 + p.x*.58 - time*1.26)*.31; float sheets = sin(lamina * 5.1 + cos(p.x * 1.4 + p.y*.91 + time*2.1)); float weave = abs(sin(p.x*2.3 + sin(p.y*3.1 + time)) *
      sin(p.y*2.7 - time*.88 + cos(p.x*1.9))); float shafts = pow(1. - weave, 16.); bool below = cameraPosition.y < waterline;
      vec3 deep = below ? vec3(.035,.25,.33) : vec3(.018,.16,.24); vec3 bright = below ? vec3(.27,.79,.86) : vec3(.12,.45,.60); vec3 water = mix(deep,bright,.31 + .23*lamina + .08*sheets);
      water += (below ? .20 : .10) * shafts * vec3(.55,.91,1.); water = mix(water,below ? vec3(.04,.36,.49) : vec3(.42,.65,.75), rim * (below ? .3 : .84));
      float dist = length(cameraPosition - waterPoint); if (!below) water = mix(water,vec3(.43,.65,.76),min(.73,dist*.007)); gl_FragColor = vec4(water,arrivalSceneryOpacity);
      #include <colorspace_fragment>
      }`,
  });
  const surface = new Mesh(new PlaneGeometry(220, 220, 90, 90), paint);
  surface.position.set(at.x, waterline, at.z);
  surface.rotation.x = -Math.PI / 2;
  root.add(surface);
  return (seconds: number) => {
    clock.value = seconds;
  };
}
function oceanSky(root: Group, at: Vector3) {
  const tone = { value: 1 };
  const paint = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: { water: tone, arrivalSceneryOpacity: opacity() },
    transparent: true,
    vertexShader: `
      varying vec3 viewRay; void main() {
      viewRay = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `
      varying vec3 viewRay; uniform float water,arrivalSceneryOpacity; void main() { float y = normalize(viewRay).y; vec3 sky = mix(vec3(.52,.72,.83),vec3(.15,.42,.66),smoothstep(-.05,.62,y));
      float rays = pow(max(0.,dot(normalize(viewRay), normalize(vec3(-.4,.8,-.22)))),6.); vec3 ocean = mix(vec3(.015,.12,.21),vec3(.09,.44,.53),smoothstep(-.53,.67,y)); ocean += rays * vec3(.11,.31,.28);
      gl_FragColor = vec4(mix(sky,ocean,water),arrivalSceneryOpacity);
      #include <colorspace_fragment>
      }`,
  });
  const dome = new Mesh(new SphereGeometry(64, 20, 12), paint);
  dome.position.copy(at);
  dome.renderOrder = -20;
  root.add(dome);
  return (water: number) => {
    tone.value = water;
  };
}
function bubbles(root: Group, route: ReturnType<typeof oceanDigRoute>) {
  const random = seeded(3083);
  const drops = Array.from({ length: 66 }, (_, i) => {
    const start = oceanDigBreachSeconds - 0.07 + random() ** (i < 26 ? 2.7 : 0.9) * 1.99;
    return {
      start,
      source: route.sample(start, new Vector3()),
      angle: random() * Math.PI * 2,
      spread: 0.19 + random() * 0.78,
      speed: 0.63 + random() * 1.58,
      radius: 0.021 + random() ** 2 * 0.083,
      life: 0.48 + random() * 0.79,
    };
  });
  const paint = new MeshStandardMaterial({ color: 0xc8fcff, emissive: 0x599ebd, roughness: 0.21 });
  paint.transparent = true;
  paint.depthWrite = false;
  paint.opacity = 0.49;
  const group = new InstancedMesh(new SphereGeometry(1, 10, 6), paint, drops.length);
  group.frustumCulled = false;
  group.renderOrder = 5;
  root.add(group);
  const matrix = new Object3D();
  return (seconds: number) => {
    drops.forEach((drop, i) => {
      const age = seconds - drop.start;
      const t = Math.max(0, age);
      const height = Math.max(drop.source.y, route.waterline - depth + 0.1) + t * drop.speed;
      const float = t * drop.spread;
      const size =
        drop.radius *
        tunnelFade(0, 0.1, age) *
        (1 - tunnelFade(drop.life - 0.23, drop.life, age)) *
        (1 - tunnelFade(route.waterline - 0.16, route.waterline - 0.018, height));
      matrix.position.set(
        drop.source.x + float * Math.cos(drop.angle) + Math.sin(age * 6 + i) * 0.09,
        Math.min(height, route.waterline - 0.012),
        drop.source.z + float * Math.sin(drop.angle),
      );
      matrix.scale.set(size, size * 1.24, size);
      matrix.updateMatrix();
      group.setMatrixAt(i, matrix.matrix);
    });
    group.instanceMatrix.needsUpdate = true;
  };
}
function rockBurst(root: Group, at: Vector3) {
  const random = seeded(3730);
  const stones = Array.from({ length: 28 }, () => ({
    angle: random() * Math.PI * 2,
    speed: 0.32 + random() * 2.15,
    width: 0.024 + random() * 0.104,
    delay: random() * 0.17,
  }));
  const burst = new InstancedMesh(
    new IcosahedronGeometry(1, 0),
    new MeshStandardMaterial({ color: 0x9c8963, roughness: 0.95 }),
    stones.length,
  );
  burst.frustumCulled = false;
  root.add(burst);
  const matrix = new Object3D();
  return (seconds: number) => {
    const time = seconds - oceanDigBreachSeconds;
    burst.visible = time >= 0 && time < 1.23;
    if (!burst.visible) return;
    stones.forEach((stone, i) => {
      const t = Math.max(0, time - stone.delay);
      const radius = 0.14 + t * stone.speed * 0.84;
      const rise = t * (1.9 + stone.speed * 0.68) - t * t * 2.65;
      matrix.position.set(
        at.x + Math.cos(stone.angle) * radius,
        at.y + Math.max(0.045, rise),
        at.z + Math.sin(stone.angle) * radius,
      );
      matrix.rotation.set(t * 4, i, t * 3.8);
      matrix.scale.setScalar(stone.width * tunnelFade(0, 0.06, t) * (1 - tunnelFade(0.5, 1.03, t)));
      matrix.updateMatrix();
      burst.setMatrixAt(i, matrix.matrix);
    });
    burst.instanceMatrix.needsUpdate = true;
  };
}
function foam(root: Group, at: Vector3, waterline: number) {
  const ring = new Mesh(
    new RingGeometry(0.92, 1, 44),
    new MeshBasicMaterial({
      color: 0xcbf7fc,
      side: DoubleSide,
      transparent: true,
      depthWrite: false,
    }),
  );
  ring.position.set(at.x, waterline + 0.092, at.z);
  ring.rotation.x = -Math.PI / 2;
  ring.renderOrder = 7;
  root.add(ring);
  return (seconds: number) => {
    const age = seconds - oceanDigSurfaceSeconds + 0.4;
    ring.visible = age > 0 && age < 1.62;
    ring.scale.setScalar(0.28 + Math.max(0, age) * 1.17);
    ring.material.opacity = tunnelFade(0, 0.11, age) * (1 - tunnelFade(0.2, 1.61, age)) * 0.57;
  };
}
function isMesh(node: Object3D): node is Mesh {
  return node instanceof Mesh;
}
function release(root: Group): void {
  root.traverse((node) => {
    if (!isMesh(node)) return;
    node.geometry.dispose();
    for (const mat of Array.isArray(node.material) ? node.material : [node.material]) mat.dispose();
    if (node instanceof InstancedMesh) node.dispose();
  });
  root.removeFromParent();
}
/** The ocean set and shot can be evaluated forward, backward, or directly at any film time. */
export function createOceanDigEmergence(tunnel: TunnelRoute, gopher: GopherModel) {
  const route = oceanDigRoute(tunnel);
  const root = new Group();
  root.name = "Tunnel seabed breach and ocean ascent";
  root.visible = false;
  const district = new Group();
  district.name = districtName;
  root.add(district);
  const updateSeabed = seabed(district, tunnel);
  const updateSea = oceanSkin(district, route.touchdown, route.waterline);
  const updateSky = oceanSky(district, route.touchdown);
  const updateBubbles = bubbles(root, route);
  const updateRocks = rockBurst(root, tunnel.exit);
  const updateFoam = foam(root, route.touchdown, route.waterline);
  const submersion = createDigSubmersion(gopher.root, route.waterline + 0.008);
  const eye = new Vector3();
  const focus = new Vector3();
  const priorAim = new Vector3();
  const position = new Vector3();
  const attitude = new Euler(0, Math.PI - 0.67, 0, "YXZ");
  function update(seconds: number, camera: PerspectiveCamera): void {
    submersion.update(seconds > oceanDigSurfaceSeconds - 0.24);
    root.visible = seconds >= oceanDigBreachSeconds - 0.17;
    if (!root.visible) return;
    updateSeabed(seconds);
    updateSea(seconds);
    updateBubbles(seconds);
    updateRocks(seconds);
    updateFoam(seconds);
    route.sample(seconds, position);
    if (seconds < oceanDigBreachSeconds) return;
    const start = tunnelFade(oceanDigBreachSeconds, oceanDigBreachSeconds + 0.34, seconds);
    const rise = tunnelFade(oceanDigBreachSeconds + 0.2, oceanDigSurfaceSeconds - 0.62, seconds);
    const emerge = tunnelFade(oceanDigSurfaceSeconds - 0.72, oceanDigSurfaceSeconds, seconds);
    const paddle = ((seconds - oceanDigBreachSeconds) * 1.79 + 0.43) % 1;
    if (emerge > 0) {
      gopher.pose("Wave", 0.12, { clip: "DigUnderground", progress: paddle, weight: 1 - emerge });
    } else {
      gopher.pose("DigUnderground", paddle);
    }
    gopher.root.position.copy(position);
    attitude.set(
      -0.85 + rise * 0.17 + emerge * 0.68,
      (Math.PI - 0.67) * (1 - emerge) - 0.26 * emerge,
      Math.sin(paddle * Math.PI * 2) * 0.11 * start * (1 - emerge),
      "YXZ",
    );
    gopher.root.quaternion.setFromEuler(attitude);
    const cameraMix = tunnelFade(
      oceanDigBreachSeconds + 0.03,
      oceanDigBreachSeconds + 0.7,
      seconds,
    );
    const pan = tunnelFade(oceanDigBreachSeconds + 0.22, oceanDigSurfaceSeconds - 0.41, seconds);
    const portrait = Math.max(0, 0.84 / camera.aspect - 1);
    const azimuth = 2.2 - pan * 2.41;
    const distance = 3.45 + emerge * 1.45 + portrait * (1 - emerge) * 1.55;
    eye.set(
      position.x + Math.sin(azimuth) * distance,
      position.y - 0.36 + emerge * 1.6,
      position.z + Math.cos(azimuth) * distance,
    );
    focus.copy(position);
    focus.y += 0.39 - emerge * 0.06;
    camera.getWorldDirection(priorAim).multiplyScalar(4.1).add(camera.position);
    camera.position.lerp(eye, cameraMix);
    camera.lookAt(focus.lerp(priorAim, 1 - cameraMix));
    updateSky(1 - tunnelFade(route.waterline - 0.22, route.waterline + 0.33, camera.position.y));
  }
  return {
    root,
    ...route,
    update,
    dispose: () => {
      release(root);
    },
  };
}
