/** Recovered reflected puddle, growing ripple rings, and flop-size splash beats. */
import {
  CircleGeometry,
  Group,
  InstancedMesh,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  RingGeometry,
  SphereGeometry,
  type Vector3,
} from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { disposeTurntableArt } from "../../../gopher/disposeTurntableArt";
import { rainCurtain } from "./rainCurtain";
import { stormBank } from "./stormBank";
const ease = MathUtils.smoothstep;
export const stompAt = 7.55;
export function rainCloud(stage: Group) {
  const cloud = stormBank(),
    rain = rainCurtain();
  stage.add(cloud.root, rain.rain);
  return {
    draw(t: number): void {
      cloud.draw(t, ease(t, 0.05, 1.85) * (1 - ease(t, 10.2, 12.35)));
      rain.draw(t, ease(t, 0.63, 2.65) * (1 - ease(t, 9.65, 11.8)));
    },
    dispose(): void {
      cloud.dispose();
      rain.dispose();
    },
  };
}
export function reflectiveStomp(stage: Group, center: Vector3, reflected: boolean) {
  const group = new Group();
  group.position.copy(center);
  stage.add(group);
  const disk = new CircleGeometry(0.48, 28);
  const puddle = reflected
    ? new Reflector(disk, {
        textureWidth: 128,
        textureHeight: 128,
        color: 0x9dbccb,
        multisample: 0,
      })
    : new Mesh(disk, new MeshBasicMaterial({ color: 0x718d9c, opacity: 0.48, transparent: true }));
  if (puddle instanceof Reflector) {
    const render = puddle.onBeforeRender.bind(puddle);
    let previous = -Infinity;
    puddle.onBeforeRender = (...args) => {
      const now = performance.now();
      if (now - previous < 145) return;
      previous = now;
      render(...args);
    };
  }
  puddle.rotation.x = -Math.PI / 2;
  puddle.scale.y = 0.58;
  group.add(puddle);
  const edge = new Mesh(
    new RingGeometry(0.42, 0.49, 24),
    new MeshBasicMaterial({ color: 0xa6d5e1, transparent: true, opacity: 0.31, depthWrite: false }),
  );
  edge.rotation.x = -Math.PI / 2;
  edge.position.y = 0.002;
  group.add(edge);
  const waves = Array.from({ length: 8 }, () => {
    const wave = new Mesh(
      new RingGeometry(0.936, 1, 24),
      new MeshBasicMaterial({ color: 0xd2effa, transparent: true, depthWrite: false }),
    );
    wave.rotation.x = -Math.PI / 2;
    wave.position.y = 0.006;
    group.add(wave);
    return wave;
  });
  const drops = new InstancedMesh(
    new SphereGeometry(1, 7, 5),
    new MeshBasicMaterial({ color: 0xa5e2fa }),
    29,
  );
  drops.frustumCulled = false;
  group.add(drops);
  const pose = new Object3D();
  function animateRipples(t: number, age: number, wet: number): void {
    for (const [index, wave] of waves.entries()) {
      if (index < 2) {
        const u = (age - index * 0.13) / 0.98;
        const ring = 0.17 + 0.45 * u;
        wave.visible = u > 0 && u < 1;
        wave.position.x = wave.position.z = 0;
        wave.scale.set(ring, ring * 0.62, 1);
        wave.material.opacity = 0.73 * (1 - u);
      } else {
        const phase = t * (1.32 + index * 0.031) + index * 0.59;
        const u = phase % 1;
        const ring = (0.013 + 0.116 * u) * wet;
        wave.visible = u > 0 && u < 0.85 && wet > 0.05;
        wave.position.x = Math.sin(index * 4.3 + Math.floor(phase)) * 0.28 * wet;
        wave.position.z = Math.cos(index * 3.2 + Math.floor(phase)) * 0.18 * wet;
        wave.scale.set(ring, ring, 1);
        wave.material.opacity = 0.53 * wet * (1 - u);
      }
    }
  }
  return {
    draw(t: number): void {
      const wet = ease(t, 1.38, 6.95) * (1 - ease(t, 10.7, 12.27));
      group.visible = wet > 0.01;
      puddle.scale.set(Math.max(0.005, wet), Math.max(0.003, wet * 0.58), 1);
      edge.scale.copy(puddle.scale);
      const age = t - stompAt;
      animateRipples(t, age, wet);
      drops.visible = age > 0 && age < 0.89;
      if (!drops.visible) return;
      for (let i = 0; i < drops.count; i++) {
        const a = i * 2.39996;
        const velocity = 0.74 + (i % 7) * 0.177;
        const radius = age * (0.76 + (i % 6) * 0.17);
        const up = age * velocity - age * age * 1.66;
        const size = (0.021 + (i % 4) * 0.006) * (1 - ease(age, 0.57, 0.88));
        pose.position.set(Math.cos(a) * radius, Math.max(0.005, up), Math.sin(a) * radius * 0.75);
        pose.scale.set(size, size * 1.35, size);
        pose.updateMatrix();
        drops.setMatrixAt(i, pose.matrix);
      }
      drops.instanceMatrix.needsUpdate = true;
    },
    dispose(): void {
      if (puddle instanceof Reflector) puddle.getRenderTarget().dispose();
      stage.remove(group);
      disposeTurntableArt(group);
      drops.dispose();
    },
  };
}
