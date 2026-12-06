/** A handcrafted showroom: warm spot, brass turntable, and numbered radial seats. */
import {
  AdditiveBlending,
  AmbientLight,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SpotLight,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
} from "three";

export const turntableRadius = 3.42;
export const podiumHeight = 0.176;
const brass = 0x9d7341;

function surface(color: number, metalness = 0, roughness = 0.52): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, metalness, roughness });
}

function round(
  parent: Group,
  radius: number,
  height: number,
  y: number,
  material: MeshStandardMaterial,
  segments = 90,
): void {
  const mesh = new Mesh(new CylinderGeometry(radius, radius, height, segments), material);
  mesh.position.y = y;
  parent.add(mesh);
}

function hoop(parent: Group, radius: number, thickness: number, y: number, color: number): void {
  const mesh = new Mesh(new TorusGeometry(radius, thickness, 8, 120), surface(color, 0.74));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  parent.add(mesh);
}

function softDisk(radius: number, stops: ReadonlyArray<readonly [number, string]>): Mesh {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 144;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Cannot create turntable lighting");
  const gradient = ctx.createRadialGradient(72, 72, 0, 72, 72, 72);
  for (const [position, color] of stops) gradient.addColorStop(position, color);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 144, 144);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const disk = new Mesh(
    new CircleGeometry(radius, 64),
    new MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  disk.rotation.x = -Math.PI / 2;
  return disk;
}

function turntable(): Group {
  const base = new Group();
  round(base, 4.1, 0.18, -0.22, surface(0x161c22, 0.38));
  round(base, 4.17, 0.039, -0.114, surface(brass, 0.74));
  round(base, 4.21, 0.105, -0.048, surface(0x202b30, 0.31));
  round(base, 4.12, 0.018, 0.012, surface(0x283a40, 0.22, 0.64));
  hoop(base, 4.126, 0.012, 0.026, 0xa2784c);
  hoop(base, 2.84, 0.009, 0.025, 0x65747a);
  hoop(base, 2.76, 0.005, 0.023, 0x3a5658);
  return base;
}

function pedestal(): Group {
  const seat = new Group();
  round(seat, 0.43, 0.068, 0.06, surface(0x1d2d32, 0.5), 32);
  round(seat, 0.418, 0.031, 0.11, surface(brass, 0.63), 32);
  round(seat, 0.405, 0.049, 0.149, surface(0x33444a, 0.15, 0.65), 32);
  const shadow = softDisk(0.38, [
    [0, "rgba(6,13,15,.42)"],
    [0.56, "rgba(6,13,15,.29)"],
    [1, "rgba(6,13,15,0)"],
  ]);
  shadow.position.y = podiumHeight + 0.002;
  seat.add(shadow);
  return seat;
}

// One additive shell suggests fine air haze without costly volumetric lighting.
function spotlightHaze(light: SpotLight): Mesh {
  const ground = new Vector3(0, 0.035, turntableRadius);
  const axis = light.position.clone().sub(ground);
  const length = axis.length();
  const beam = new Mesh(
    new CylinderGeometry(0.018, Math.tan(light.angle) * length, length, 48, 1, true),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vView;
        varying float vHeight;
        void main() {
          vec4 point = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalMatrix * normal;
          vView = -point.xyz;
          vHeight = uv.y;
          gl_Position = projectionMatrix * point;
        }
      `,
      fragmentShader: `
        varying vec3 vNormal;
        varying vec3 vView;
        varying float vHeight;
        void main() {
          float feather = smoothstep(0.02, 0.85, dot(normalize(vNormal), normalize(vView)));
          float fade = smoothstep(0.0, 0.14, vHeight) * (1.0 - smoothstep(0.54, 1.0, vHeight));
          gl_FragColor = vec4(1.0, 0.83, 0.60, 0.18 * feather * fade);
        }
      `,
    }),
  );
  beam.position.copy(ground).addScaledVector(axis, 0.5);
  beam.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), axis.normalize());
  return beam;
}

function stageLights(scene: Scene) {
  const ambient = new AmbientLight(0x9cbecc, 0.56);
  const sky = new HemisphereLight(0xb4d3e8, 0x766243, 1.1);
  const rim = new DirectionalLight(0x8fcefd, 1.35);
  rim.position.set(-3.8, 4.8, -4.2);
  const fill = new DirectionalLight(0xb8cfe8, 0.66);
  fill.position.set(2, 2, 6);
  const spot = new SpotLight(0xffe5c5, 155, 14, 0.205, 0.61, 2);
  spot.position.set(0, 5.3, 6.1);
  spot.target.position.set(0, 0.54, turntableRadius);
  scene.add(ambient, sky, rim, fill, spot, spot.target, spotlightHaze(spot));
  return (compact: boolean): void => {
    // The larger handheld figure sits closer to the lamp; preserve its face highlights.
    spot.intensity = compact ? 112 : 155;
  };
}

/** In the dim rear, coarse silhouettes keep every stop occupied at low rendering cost. */
function silhouette(geometry: SphereGeometry, material: MeshStandardMaterial): Group {
  const figure = new Group();
  for (const [x, y, z, sx, sy, sz] of [
    [0, 0.42, 0, 0.27, 0.24, 0.22],
    [0, 0.69, 0.03, 0.25, 0.24, 0.22],
    [-0.17, 0.85, 0.0, 0.098, 0.104, 0.069],
    [0.17, 0.85, 0.0, 0.098, 0.104, 0.069],
  ] as const) {
    const part = new Mesh(geometry, material);
    part.position.set(x, y, z);
    part.scale.set(sx, sy, sz);
    figure.add(part);
  }
  return figure;
}

/** Decorative rear figures stay on the compact deck without extra selectable stops. */
function rearAudience(geometry: SphereGeometry, material: MeshStandardMaterial): Group {
  const audience = new Group();
  audience.name = "Rear turntable silhouettes";
  audience.visible = false;
  for (let i = -2; i <= 2; i++) {
    const angle = Math.PI + 0.62 * i;
    const seat = pedestal();
    seat.position.set(Math.sin(angle) * 2.5, 0, Math.cos(angle) * 2.5);
    seat.rotation.y = angle;
    seat.scale.setScalar(0.91);
    seat.add(silhouette(geometry, material));
    audience.add(seat);
  }
  return audience;
}

/** The light and camera are world-fixed; the table, seats and cast rotate together. */
export function buildTurntable(count: number) {
  const scene = new Scene();
  scene.background = new Color(0x122026);
  scene.fog = new Fog(0x122026, 8.9, 19);
  const camera = new PerspectiveCamera(39, 1, 0.08, 28);
  camera.position.set(0.48, 2.2, 9.1);
  camera.lookAt(0.44, 0.66, 1.25);
  const floor = new Mesh(new PlaneGeometry(60, 60), surface(0x1e3039, 0.21, 0.86));
  floor.position.y = -0.315;
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const setCompactSpotlight = stageLights(scene);
  const table = new Group();
  const deck = turntable();
  table.add(deck);
  scene.add(table);
  const pool = softDisk(1.02, [
    [0, "rgba(255,222,164,.35)"],
    [0.53, "rgba(255,215,151,.18)"],
    [1, "rgba(255,207,126,0)"],
  ]);
  pool.position.set(0, 0.032, turntableRadius);
  scene.add(pool);
  const silhouetteGeometry = new SphereGeometry(1, 10, 8);
  const silhouettePaint = surface(0x1b3039, 0, 0.92);
  const rear = rearAudience(silhouetteGeometry, silhouettePaint);
  table.add(rear);
  const shadows: Group[] = [];
  const slots = Array.from({ length: count }, (_, index) => {
    const angle = (index * Math.PI * 2) / count;
    const slot = pedestal();
    slot.position.set(Math.sin(angle) * turntableRadius, 0, Math.cos(angle) * turntableRadius);
    slot.rotation.y = angle;
    const shadow = silhouette(silhouetteGeometry, silhouettePaint);
    slot.add(shadow);
    shadows.push(shadow);
    table.add(slot);
    return slot;
  });
  return { scene, camera, table, deck, slots, shadows, rear, setCompactSpotlight };
}
