/** Layered, device-friendly atmosphere for the illustrative flight replay. */
import {
  BackSide,
  BufferGeometry,
  CanvasTexture,
  Color,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Fog,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  Points,
  PointsMaterial,
  type PerspectiveCamera,
  type Scene,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector3,
} from "three";
import {
  cinematicContactSeconds,
  cinemaRandom,
  fade,
  heightBands,
  type CinematicRoute,
} from "./cinematicFlight";
const palettes = [
  [0, 0x629ac0, 0xffd4a4, 0x9db5a5, 0xa1b3b1],
  [1.9, 0x91aec2, 0xffeed9, 0xa8bcae, 0xc6d1d4],
  [3.5, 0x171f35, 0x435269, 0x293447, 0x4f5b70],
  [4.8, 0x253f67, 0xaab9db, 0x7794b0, 0x8eadd2],
  [6.1, 0x070e27, 0x416b9c, 0x16355c, 0x739fc7],
  [7.8, 0x09182f, 0x588dba, 0x1f4b74, 0x739fc7],
] as const;
const paletteColors = palettes.map(([time, a, b, c, f]) => ({
  time,
  colors: [new Color(a), new Color(b), new Color(c), new Color(f)] as const,
}));
function mood(seconds: number, colors: Color[]): void {
  const i = paletteColors.findIndex((palette, index) => index > 0 && seconds <= palette.time);
  const a = paletteColors[i < 0 ? paletteColors.length - 2 : i - 1];
  const b = paletteColors[i < 0 ? paletteColors.length - 1 : i];
  if (!a || !b) return;
  const mix = fade(a.time, b.time, seconds);
  for (const [index, color] of colors.entries()) {
    const start = a.colors[index];
    const end = b.colors[index];
    if (start && end) color.copy(start).lerp(end, mix);
  }
}
function backdrop(scene: Scene, cloudBase: number) {
  const colors = [new Color(), new Color(), new Color(), new Color()];
  const [top, horizon, below] = colors;
  const uniforms = {
    top: { value: top },
    horizon: { value: horizon },
    below: { value: below },
    orbital: { value: 0 },
    reveal: { value: 0 },
    geographic: { value: 0 },
  };
  const sky = new Mesh(
    new SphereGeometry(104, 36, 18),
    new ShaderMaterial({
      uniforms,
      side: BackSide,
      depthWrite: false,
      transparent: true,
      vertexShader: `
        varying vec3 ray;
        void main() {
          ray = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 top, horizon, below;
        uniform float orbital, reveal, geographic;
        varying vec3 ray;
        void main() {
          vec3 d = normalize(ray);
          vec3 c = mix(horizon, top, smoothstep(-.02, .68, d.y));
          c = mix(c, below, smoothstep(.00, .55, -d.y));
          float curvature = -.23 - .13 * pow(d.x * .8 + d.z * .55, 2.);
          float earth = 1. - smoothstep(curvature-.018, curvature+.008, d.y);
          float limb = exp(-abs(d.y-curvature)*48.);
          vec3 highSky = mix(top, below, earth);
          highSky += vec3(.12, .36, .76) * limb * .65;
          c = mix(c, mix(highSky, top, geographic), orbital);
          gl_FragColor = vec4(c, reveal);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  sky.renderOrder = -80;
  sky.frustumCulled = false;
  scene.add(sky);
  const fog = new Fog(0xb9ccd4, 2, 34);
  scene.fog = fog;
  return (height: number, camera: PerspectiveCamera, pulse: number, globe: number): number => {
    const cloud = fade(cloudBase * 0.8, cloudBase * 1.4, height);
    const storm = fade(heightBands.storm, 25, height) * (1 - fade(32, 54, height));
    const orbital = fade(heightBands.atmosphere, 67, height);
    mood(1.9 * cloud + 1.62 * storm + 4.65 * orbital, colors);
    horizon?.multiplyScalar(1 + pulse * 0.24);
    const reveal = Math.max(cloud, globe);
    sky.visible = reveal > 0;
    sky.position.copy(camera.position);
    uniforms.orbital.value = orbital;
    uniforms.reveal.value = reveal;
    uniforms.geographic.value = globe;
    fog.near = 5.8 - cloud * 3.5 + orbital * 20;
    fog.far = 39 + orbital * 65 - storm * 18;
    fog.color.copy(colors[3] ?? new Color());
    return orbital;
  };
}
function vaporTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not draw cinematic cloud texture");
  for (const [x, y, radius] of [
    [52, 59, 42],
    [74, 58, 42],
    [61, 46, 39],
    [43, 73, 31],
    [84, 73, 29],
    [63, 77, 39],
  ] as const) {
    const gradient = ctx.createRadialGradient(x, y, radius * 0.17, x, y, radius);
    gradient.addColorStop(0, "rgba(255,255,255,.85)");
    gradient.addColorStop(0.45, "rgba(241,248,255,.53)");
    gradient.addColorStop(1, "rgba(215,223,235,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
  }
  ctx.globalCompositeOperation = "source-atop";
  const shade = ctx.createLinearGradient(0, 25, 0, 115);
  shade.addColorStop(0, "rgba(255,255,255,0)");
  shade.addColorStop(0.48, "rgba(175,191,210,.08)");
  shade.addColorStop(1, "rgba(105,128,154,.45)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
function cloudBanks(scene: Scene, route: CinematicRoute, cloudBase: number) {
  const map = vaporTexture();
  const random = cinemaRandom(83822);
  const center = new Vector3();
  const direction = new Vector3();
  const batches = new Group();
  const clouds: Array<{
    sprite: Sprite;
    x: number;
    tint: Color;
    storm: boolean;
    opacity: number;
  }> = [];
  const banks = [
    [route.crossing("cloud") ?? route.apex * 0.55, false],
    [
      route.crossing("cloud", true) ?? route.apex + (cinematicContactSeconds - route.apex) * 0.4,
      false,
    ],
    [route.crossing("storm"), true],
    [route.crossing("storm", true), true],
  ] as const;
  for (const [time, storm] of banks) {
    if (time === undefined) continue;
    route.sample(time, center, direction);
    for (let i = 0; i < (storm ? 16 : 18); i++) cloud(i, storm);
  }
  function cloud(i: number, storm: boolean): void {
    const side = i % 2 ? -1 : 1;
    const x = center.x + side * (1.5 + random() * 12);
    // Soft masses flank the rider and underfill the camera instead of sitting off-screen.
    const y = center.y + (random() - (i % 4 ? 0.68 : 0.22)) * 6.6;
    const z = center.z + (random() - 0.52) * 13;
    const tint = new Color(storm ? (i % 2 ? 0x354158 : 0x65748d) : i % 2 ? 0xf7f0e5 : 0xf0f7ff);
    const opacity = (storm ? 0.72 : 0.6) + random() * 0.22;
    const sprite = new Sprite(
      new SpriteMaterial({
        map,
        opacity,
        color: tint,
        depthWrite: false,
        fog: false,
      }),
    );
    const span = 4.3 + random() * 10;
    sprite.scale.set(span * (1.3 + random() * 0.8), span * (0.68 + (i % 4) * 0.075), 1);
    sprite.position.set(x, y, z);
    sprite.renderOrder = -50;
    batches.add(sprite);
    clouds.push({ sprite, x, tint, storm, opacity });
  }
  scene.add(batches);
  return {
    update(seconds: number, height: number, pulse: number, camera: PerspectiveCamera): void {
      for (const { sprite, x, tint, storm, opacity } of clouds) {
        sprite.position.x = x + Math.sin(seconds * 0.18 + x) * 1.0;
        sprite.material.color.copy(tint).multiplyScalar(storm ? 1 + pulse * 0.35 : 1);
        const distance = camera.position.distanceTo(sprite.position);
        sprite.material.opacity =
          opacity *
          fade(1.2, 3.0, distance) *
          (1 - fade(35, 60, distance)) *
          (storm
            ? fade(heightBands.storm - 1, 23, height)
            : fade(cloudBase * 0.55, cloudBase * 1.16, height));
      }
    },
    dispose(): void {
      map.dispose();
      clouds.forEach(({ sprite }) => {
        sprite.material.dispose();
      });
    },
  };
}
function atmosphereStars(scene: Scene) {
  const random = cinemaRandom(4742);
  const positions: number[] = [];
  for (let i = 0; i < 750; i++) {
    const yaw = random() * Math.PI * 2;
    const pitch = random() * 1.38;
    positions.push(
      98 * Math.cos(pitch) * Math.cos(yaw),
      98 * Math.sin(pitch),
      98 * Math.cos(pitch) * Math.sin(yaw),
    );
  }
  const geom = new BufferGeometry();
  geom.setAttribute("position", new Float32BufferAttribute(positions, 3));
  const stars = new Points(
    geom,
    new PointsMaterial({
      color: 0xddeaff,
      size: 0.105,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    }),
  );
  stars.frustumCulled = false;
  stars.renderOrder = -70;
  scene.add(stars);
  return (camera: PerspectiveCamera, amount: number): void => {
    stars.position.copy(camera.position);
    stars.visible = amount > 0.015;
    stars.material.opacity = amount * 0.9;
  };
}
function stormRain(scene: Scene) {
  const random = cinemaRandom(74223);
  const lanes = Array.from(
    { length: 154 },
    () => [(random() - 0.5) * 13, random() * 10, (random() - 0.5) * 17] as const,
  );
  const positions = new Float32BufferAttribute(new Float32Array(lanes.length * 6), 3);
  positions.setUsage(DynamicDrawUsage);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", positions);
  const rain = new LineSegments(
    geometry,
    new LineBasicMaterial({
      color: 0xc0d7ed,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  rain.frustumCulled = false;
  scene.add(rain);
  return (seconds: number, subject: Vector3, strength: number): void => {
    rain.visible = strength > 0.01;
    if (!rain.visible) return;
    rain.material.opacity = strength * 0.3;
    rain.position.copy(subject);
    lanes.forEach(([x, initial, z], i) => {
      const y = 5 - ((initial + seconds * 16) % 10);
      positions.setXYZ(i * 2, x, y, z);
      positions.setXYZ(i * 2 + 1, x - 0.13, y - 0.72, z + 0.39);
    });
    positions.needsUpdate = true;
  };
}
function lightning(scene: Scene) {
  const branches = new Float32BufferAttribute(new Float32Array(66), 3);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", branches);
  const bolt = new LineSegments(
    geometry,
    new LineBasicMaterial({
      color: 0xcdedff,
      opacity: 0,
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  );
  bolt.frustumCulled = false;
  scene.add(bolt);
  const origin = new Vector3();
  const forward = new Vector3();
  const right = new Vector3();
  const up = new Vector3();
  const line = [
    [0, 2.4, 0.1, 1.3],
    [0.1, 1.3, -0.3, 0.72],
    [-0.3, 0.72, 0.29, 0.11],
    [0.29, 0.11, 0.13, -0.34],
    [0.13, -0.34, 0.44, -0.88],
    [0.44, -0.88, 0.24, -1.67],
    [-0.3, 0.72, -0.95, 0.44],
    [-0.95, 0.44, -1.24, -0.11],
    [0.29, 0.11, 1.04, -0.04],
    [1.04, -0.04, 1.28, -0.52],
    [0.44, -0.88, 0.78, -1.45],
  ] as const;
  const a = new Vector3();
  const b = new Vector3();
  return (subject: Vector3, camera: PerspectiveCamera, pulse: number): void => {
    bolt.visible = pulse > 0.015;
    if (!bolt.visible) return;
    bolt.material.opacity = pulse * 0.83;
    camera.getWorldDirection(forward);
    right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    origin
      .copy(subject)
      .addScaledVector(forward, 6.2)
      .addScaledVector(right, 3.1)
      .addScaledVector(up, 0.92);
    line.forEach(([ax, ay, bx, by], i) => {
      a.copy(origin).addScaledVector(right, ax).addScaledVector(up, ay);
      b.copy(origin).addScaledVector(right, bx).addScaledVector(up, by);
      branches.setXYZ(i * 2, a.x, a.y, a.z);
      branches.setXYZ(i * 2 + 1, b.x, b.y, b.z);
    });
    branches.needsUpdate = true;
  };
}
export function cinematicWeather(scene: Scene, route: CinematicRoute) {
  const cloudBase = Math.min(heightBands.cloud, Math.max(0.5, route.apexHeight * 0.42));
  const sky = backdrop(scene, cloudBase);
  const stars = atmosphereStars(scene);
  const clouds = cloudBanks(scene, route, cloudBase);
  const rain = stormRain(scene);
  const charge = lightning(scene);
  return {
    update(seconds: number, subject: Vector3, camera: PerspectiveCamera, globe = 0): number {
      const height = route.altitude(seconds);
      const storm =
        fade(heightBands.storm, 25, height) * (1 - fade(31, heightBands.atmosphere, height));
      const hit = route.crossing("storm") ?? Infinity;
      const pulse = Math.exp(-(((seconds - hit - 0.31) / 0.16) ** 2)) * storm;
      const orbital = sky(height, camera, pulse, globe);
      stars(camera, orbital);
      rain(seconds, subject, storm);
      charge(subject, camera, pulse);
      clouds.update(seconds, height, pulse, camera);
      return pulse;
    },
    dispose(): void {
      clouds.dispose();
    },
  };
}
