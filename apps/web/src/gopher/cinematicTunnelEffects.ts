/** Dirt thrown by digging paws and soft-edged surface bursts for the tunnel replay. */
import {
  CanvasTexture,
  Color,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  Sprite,
  SpriteMaterial,
  Vector3,
} from "three";
import {
  tunnelDigSeconds,
  tunnelFade,
  tunnelLandSeconds,
  tunnelPopSeconds,
  type TunnelRoute,
} from "./cinematicTunnelPath";

const burstCount = 24;
const strokeCount = 30;
const settleCount = 12;

function dustMap(): CanvasTexture | undefined {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const fade = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
  fade.addColorStop(0, "rgba(255,255,255,0.62)");
  fade.addColorStop(0.44, "rgba(255,255,255,0.28)");
  fade.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 64, 64);
  return new CanvasTexture(canvas);
}

function cloud(root: Group, texture: CanvasTexture | undefined) {
  const sprite = new Sprite(
    new SpriteMaterial({
      map: texture ?? null,
      color: 0xd0ad81,
      transparent: true,
      depthWrite: false,
      opacity: 0,
    }),
  );
  root.add(sprite);
  return sprite;
}

function sampleCloud(sprite: Sprite, origin: Vector3, seconds: number): void {
  sprite.visible = seconds >= 0 && seconds < 0.85;
  if (!sprite.visible) return;
  sprite.position.copy(origin);
  sprite.position.x += seconds * 0.36;
  sprite.position.y += 0.2 + seconds * 0.43;
  sprite.scale.set(0.72 + seconds * 2.1, 0.4 + seconds * 1.05, 1);
  sprite.material.opacity =
    0.51 * tunnelFade(0, 0.12, seconds) * (1 - tunnelFade(0.2, 0.85, seconds));
}

function noise(index: number): number {
  const value = Math.sin((index + 157) * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

export function createTunnelEffects(route: TunnelRoute) {
  const root = new Group();
  const grain = new IcosahedronGeometry(1, 0);
  const clods = new InstancedMesh(
    grain,
    new MeshStandardMaterial({ color: 0x8a5a3b, roughness: 0.96 }),
    burstCount * 2 + strokeCount + settleCount,
  );
  clods.frustumCulled = false;
  const warm = new Color(0xc09b71);
  const cold = new Color(0x7c5b48);
  const color = new Color();
  for (let i = 0; i < clods.count; i++)
    clods.setColorAt(i, color.copy(warm).lerp(cold, noise(i + 31)));
  root.add(clods);
  const texture = dustMap();
  const entryDust = cloud(root, texture);
  const exitDust = cloud(root, texture);
  const landDust = cloud(root, texture);
  const object = new Object3D();
  const source = new Vector3();

  function hide(index: number): void {
    object.scale.setScalar(0);
    object.updateMatrix();
    clods.setMatrixAt(index, object.matrix);
  }

  function scattering(
    index: number,
    t: number,
    origin: Vector3,
    lift: number,
    spread: number,
  ): void {
    if (t < 0 || t > 0.85) {
      hide(index);
      return;
    }
    const angle = index * 2.399963;
    const drift = 0.52 + noise(index * 5) * 1.1;
    const height = lift * (0.66 + noise(index + 2) * 0.79) * t - t * t * 2.7;
    object.position.set(
      origin.x + Math.sin(angle) * t * drift * spread,
      origin.y + Math.max(-0.38, height),
      origin.z + Math.cos(angle) * t * drift * spread,
    );
    object.rotation.set(angle + t * 4.5, index * 0.2 + t, t * 5.6);
    object.scale.setScalar((0.02 + noise(index * 11) * 0.055) * (1 - tunnelFade(0.53, 0.85, t)));
    object.updateMatrix();
    clods.setMatrixAt(index, object.matrix);
  }

  return {
    root,
    texture,
    update(seconds: number): void {
      const entryAge = seconds - 0.15;
      const exitAge = seconds - tunnelPopSeconds;
      const landAge = seconds - tunnelLandSeconds;
      sampleCloud(entryDust, route.entry, entryAge);
      sampleCloud(exitDust, route.exit, exitAge);
      sampleCloud(landDust, route.end, landAge);
      for (let i = 0; i < burstCount; i++) {
        scattering(i, entryAge - noise(i + 8) * 0.14, route.entry, 2.3, 1.1);
        scattering(i + burstCount, exitAge - noise(i + 8) * 0.14, route.exit, 3.4, 1.4);
      }
      for (let i = 0; i < strokeCount; i++) {
        const interval = 0.44;
        const shotTime = Math.floor(seconds / interval) * interval;
        const slop = 0.04 + (i % 6) * 0.045;
        const launched = shotTime + slop - (seconds - shotTime < slop ? interval : 0);
        const index = burstCount * 2 + i;
        if (launched < tunnelDigSeconds * 0.7 || launched > tunnelPopSeconds) {
          hide(index);
          continue;
        }
        route.sample(launched, source);
        source.z -= 0.42;
        source.x += 0.12;
        source.y += 0.22;
        scattering(index, seconds - launched, source, 1.25, 0.52);
      }
      for (let i = 0; i < settleCount; i++)
        scattering(burstCount * 2 + strokeCount + i, landAge, route.end, 1.3, 0.9);
      clods.instanceMatrix.needsUpdate = true;
    },
  };
}
