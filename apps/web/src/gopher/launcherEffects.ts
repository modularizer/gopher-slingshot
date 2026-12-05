/** Reversible, deterministic launch effects keyed to each illustrated launcher. */
import { Group, Mesh, MeshBasicMaterial, OctahedronGeometry, TorusGeometry } from "three";
import type { LauncherFrame } from "./launcherFrame";
import type { LaunchCue, LauncherId, LauncherPose } from "./launcherMotion";
import { paint } from "./launcherModelParts";

interface BurstLook {
  color: number;
  count: number;
  size: number;
  drift: number;
  gravity: number;
  span: number;
  rings: number;
}
const LOOKS: Record<LauncherId, BurstLook> = {
  grass: {
    color: 0xa4d351,
    count: 7,
    size: 0.053,
    drift: 0.56,
    gravity: 0.51,
    span: 0.65,
    rings: 0,
  },
  toothpick: {
    color: 0xffd4a0,
    count: 4,
    size: 0.032,
    drift: 1.3,
    gravity: 0.7,
    span: 0.28,
    rings: 0,
  },
  sapling: {
    color: 0x8ec755,
    count: 13,
    size: 0.068,
    drift: 0.71,
    gravity: 0.31,
    span: 0.87,
    rings: 0,
  },
  neighborhood: {
    color: paint.grain,
    count: 10,
    size: 0.037,
    drift: 1.14,
    gravity: 0.85,
    span: 0.42,
    rings: 0,
  },
  region: {
    color: paint.bronze,
    count: 8,
    size: 0.058,
    drift: 0.83,
    gravity: 0.45,
    span: 0.67,
    rings: 1,
  },
  country: {
    color: 0xe7f8ff,
    count: 19,
    size: 0.031,
    drift: 2.6,
    gravity: 0.75,
    span: 0.34,
    rings: 1,
  },
  continent: {
    color: paint.flame,
    count: 24,
    size: 0.073,
    drift: 0.98,
    gravity: 1.6,
    span: 0.71,
    rings: 1,
  },
  orbital: {
    color: paint.aqua,
    count: 16,
    size: 0.06,
    drift: 1.56,
    gravity: -0.09,
    span: 0.76,
    rings: 2,
  },
  planet: {
    color: 0x63d6ff,
    count: 29,
    size: 0.077,
    drift: 2.05,
    gravity: -0.29,
    span: 0.91,
    rings: 3,
  },
};

function burstPoints(group: Group, look: BurstLook): Mesh<OctahedronGeometry, MeshBasicMaterial>[] {
  const material = new MeshBasicMaterial({
    color: look.color,
    transparent: true,
    depthWrite: false,
  });
  const geometry = new OctahedronGeometry(look.size);
  return Array.from({ length: look.count }, (_, i) => {
    const mesh = new Mesh(geometry, material);
    mesh.name = "Launch particle " + (i + 1).toString();
    group.add(mesh);
    return mesh;
  });
}

function burstRings(group: Group, look: BurstLook): Mesh<TorusGeometry, MeshBasicMaterial>[] {
  return Array.from({ length: look.rings }, (_, i) => {
    const material = new MeshBasicMaterial({
      color: look.color,
      transparent: true,
      depthWrite: false,
    });
    const mesh = new Mesh(new TorusGeometry(0.29 + i * 0.043, 0.018, 6, 32), material);
    mesh.rotation.set(i * 0.24, i * 0.38, 0.12 * i);
    group.add(mesh);
    return mesh;
  });
}

function animateParticles(
  points: Mesh<OctahedronGeometry, MeshBasicMaterial>[],
  look: BurstLook,
  time: number,
  power: number,
): void {
  points.forEach((mesh, i) => {
    const life = Math.max(0, (time - (i % 4) * 0.027) / look.span);
    const angle = i * 2.399963;
    const radius = life * look.drift * (0.42 + (i % 5) * 0.12) * (0.45 + power * 0.55);
    const offset = i % 2 === 1 ? 1 : -1;
    mesh.position.set(
      Math.cos(angle) * radius + offset * life * 0.16,
      Math.sin(angle) * radius * 0.52 + life * 0.62 - life * life * look.gravity,
      -radius * 0.91 + Math.sin(angle * 2) * 0.27,
    );
    mesh.rotation.set(angle + life * 3, life * 5, angle * life);
    const scale = Math.max(0, 1 - life);
    mesh.scale.set(scale * 0.45, scale * 1.58, scale * 0.37);
    mesh.visible = time >= (i % 4) * 0.027 && life < 1;
    mesh.material.opacity = Math.max(0, 0.94 * (1 - time / look.span));
  });
}

function animateRings(rings: Mesh<TorusGeometry, MeshBasicMaterial>[], time: number): void {
  rings.forEach((mesh, i) => {
    const burst = time - i * 0.082;
    const scale = 0.9 + Math.max(0, burst) * 5.1;
    mesh.visible = burst >= 0 && burst < 0.52;
    mesh.scale.setScalar(scale);
    mesh.position.z = -0.14 - burst * 1.54;
    mesh.material.opacity = Math.max(0, 0.7 - burst * 1.33);
  });
}

/** Build launch effects and return a stateless sampler that supports scrubbing or replay. */
export function launcherEffects(
  parent: Group,
  frame: LauncherFrame,
  id: LauncherId,
  cue: LaunchCue,
): (pose: LauncherPose, pull: number, seconds: number) => void {
  const group = new Group();
  const look = LOOKS[id];
  const points = burstPoints(group, look);
  const rings = burstRings(group, look);
  parent.add(group);
  return (pose, pull, seconds) => {
    group.visible = pose.action >= 0 && pose.action <= look.span;
    group.position.set(pose.pouchX, 1.35, 0.075);
    animateParticles(points, look, pose.action, pull);
    animateRings(rings, pose.action);
    animateProp(frame, cue, pull, seconds);
  };
}

function animateProp(frame: LauncherFrame, cue: LaunchCue, power: number, seconds: number): void {
  const active = seconds >= 0;
  const ignition = active ? Math.max(0, seconds - cue.windup * 0.43) : 0;
  const burn = Math.max(0, 1 - ignition / 0.62);
  const pulse = Math.sin(ignition * 69) * 0.18;
  frame.boosters.forEach((flame) => {
    flame.visible = active && ignition > 0 && burn > 0;
    flame.scale.y = 0.12 + (0.34 + pulse) * burn * power;
    flame.position.y = 0.81 - flame.scale.y * 0.8;
  });
  frame.rings.forEach((ring, idx) => {
    const axis = idx % 2 ? 1 : -1;
    ring.rotation.y = axis * (0.18 + power * 0.84 + ignition * 8.5);
    ring.rotation.z = axis * (0.31 + ignition * 10.2 + power * 0.45);
  });
}
