/** Follow a launched gopher into a growing earth cutaway and back to a grassy landing. */
import {
  AmbientLight,
  Color,
  DirectionalLight,
  Euler,
  Fog,
  Group,
  InstancedMesh,
  HemisphereLight,
  Mesh,
  PointLight,
  Quaternion,
  Scene,
  Sprite,
  Vector3,
  type Object3D,
  type PerspectiveCamera,
} from "three";
import { contactShadow } from "./dioramaFloor";
import type { GopherModel } from "./gopherModel";
import { createTunnelEffects } from "./cinematicTunnelEffects";
import { createTunnelGround } from "./cinematicTunnelGround";
import {
  cinematicTunnelSeconds,
  createTunnelRoute,
  tunnelClimbSeconds,
  tunnelFade,
  tunnelLandSeconds,
  tunnelPopSeconds,
} from "./cinematicTunnelPath";

export { cinematicTunnelSeconds, tunnelChapter } from "./cinematicTunnelPath";

function isMesh(node: Object3D): node is Mesh {
  return node instanceof Mesh;
}
function isSprite(node: Object3D): node is Sprite {
  return node instanceof Sprite;
}
function disposeMesh(node: Mesh): void {
  node.geometry.dispose();
  const mats = Array.isArray(node.material) ? node.material : [node.material];
  for (const material of mats) material.dispose();
  if (node instanceof InstancedMesh) node.dispose();
}

export interface TunnelHandoff {
  position: Vector3;
  rotation: Quaternion;
  cameraPosition: Vector3;
  cameraDirection: Vector3;
  velocity: Vector3;
}

const cameraMarks = [
  [0, 4.6, 1.08, 2.1, 0.37],
  [0.73, 4.8, 0.81, 1.25, 0.19],
  [1.55, 4.62, 0.66, 0.95, 0.1],
  [2.83, 4.12, 0.47, -0.25, 0.1],
  [4.34, 4.55, 0.83, -1.09, 0.18],
  [5.69, 4.35, 1.03, -2.07, 0.36],
  [6.48, 3.7, 1.31, -2.85, 0.29],
  [7.52, 3.8, 1.68, -2.55, 0.43],
  [cinematicTunnelSeconds, 3.6, 1.53, -2.22, 0.46],
] as const;

function editorialCamera(seconds: number, offset: Vector3): number {
  for (let i = 1; i < cameraMarks.length; i++) {
    const a = cameraMarks[i - 1];
    const b = cameraMarks[i];
    if (!a || !b || seconds > b[0]) continue;
    const blend = tunnelFade(a[0], b[0], seconds);
    offset.set(
      a[1] + (b[1] - a[1]) * blend,
      a[2] + (b[2] - a[2]) * blend,
      a[3] + (b[3] - a[3]) * blend,
    );
    return a[4] + (b[4] - a[4]) * blend;
  }
  offset.set(3.6, 1.53, -2.22);
  return 0.46;
}

function makeCameraUpdate(handoff: TunnelHandoff) {
  const offset = new Vector3();
  const position = new Vector3();
  const focus = new Vector3();
  const originalFocus = handoff.cameraPosition
    .clone()
    .addScaledVector(
      handoff.cameraDirection,
      Math.max(1, handoff.cameraPosition.distanceTo(handoff.position)),
    );
  return (camera: PerspectiveCamera, subject: Vector3, seconds: number): void => {
    const lookHeight = editorialCamera(seconds, offset);
    const weight = tunnelFade(0, 0.75, seconds);
    position.copy(subject).add(offset);
    focus.copy(subject);
    focus.y += lookHeight;
    focus.z -= 0.28 * (1 - tunnelFade(5.4, 6.7, seconds));
    camera.position.copy(handoff.cameraPosition).lerp(position, weight);
    focus.lerp(originalFocus, 1 - weight);
    camera.lookAt(focus);
  };
}

function digProgress(seconds: number): number {
  return (0.25 * 1.42 + Math.max(0, seconds) * 1.54) % 1;
}

function animateModel(gopher: GopherModel, seconds: number): void {
  if (seconds < tunnelClimbSeconds) {
    gopher.pose("DigUnderground", digProgress(seconds));
    return;
  }
  if (seconds < tunnelPopSeconds - 0.1) {
    gopher.pose("Dig", (seconds * 1.55) % 1, {
      clip: "DigUnderground",
      progress: digProgress(seconds),
      weight: 1 - tunnelFade(tunnelClimbSeconds, tunnelClimbSeconds + 0.29, seconds),
    });
    return;
  }
  if (seconds < tunnelLandSeconds - 0.11) {
    gopher.pose("PopOut", tunnelFade(tunnelPopSeconds - 0.1, tunnelLandSeconds - 0.11, seconds), {
      clip: "Dig",
      progress: (seconds * 1.55) % 1,
      weight: 1 - tunnelFade(tunnelPopSeconds - 0.1, tunnelPopSeconds + 0.21, seconds),
    });
    return;
  }
  if (seconds < tunnelLandSeconds + 0.38) {
    gopher.pose("Land", tunnelFade(tunnelLandSeconds - 0.11, tunnelLandSeconds + 0.45, seconds), {
      clip: "PopOut",
      progress: 1,
      weight: 1 - tunnelFade(tunnelLandSeconds - 0.11, tunnelLandSeconds + 0.1, seconds),
    });
    return;
  }
  gopher.pose("Idle", (seconds - tunnelLandSeconds - 0.38) * 0.32, {
    clip: "Land",
    progress: tunnelFade(tunnelLandSeconds - 0.11, tunnelLandSeconds + 0.45, seconds),
    weight: 1 - tunnelFade(tunnelLandSeconds + 0.38, tunnelLandSeconds + 0.73, seconds),
  });
}

function createRider(handoff: TunnelHandoff, gopher: GopherModel) {
  const point = new Vector3();
  const speed = new Vector3();
  const facing = new Euler(0, 0, 0, "YXZ");
  const orientation = new Quaternion();
  return {
    point,
    speed,
    update(seconds: number): void {
      animateModel(gopher, seconds);
      const emerging = tunnelFade(5.65, 6.38, seconds);
      const tilt = -Math.atan2(speed.y, Math.max(0.1, -speed.z)) * 0.7;
      facing.set(tilt * (1 - emerging), Math.PI - 0.77 * emerging, 0, "YXZ");
      gopher.root.position.copy(point);
      gopher.root.quaternion
        .copy(handoff.rotation)
        .slerp(orientation.setFromEuler(facing), tunnelFade(0, 0.43, seconds));
      const lead = tunnelFade(0.18, 0.63, seconds) * (1 - tunnelFade(5.57, 6.23, seconds));
      if (lead > 0) gopher.aimHeadAlong(speed, lead * 0.91);
    },
  };
}

function lightScene(scene: Scene): PointLight {
  scene.add(new HemisphereLight(0xe8f2e7, 0x5f3c33, 1.48), new AmbientLight(0xffe0ad, 0.56));
  const key = new DirectionalLight(0xffe5b7, 2.1);
  key.position.set(6, 9, 1);
  const rim = new DirectionalLight(0xa9ccdb, 1.1);
  rim.position.set(-6, 5, -4);
  const lantern = new PointLight(0xffc78c, 2.9, 4.6, 2);
  scene.add(key, rim, lantern);
  return lantern;
}

/** Prepare the cutaway once; updates are deterministic and can be scrubbed or replayed. */
export function createCinematicTunnel(gopher: GopherModel, handoff: TunnelHandoff) {
  const scene = new Scene();
  scene.background = new Color(0xb3c2b4);
  scene.fog = new Fog(0xb3c2b4, 10, 30);
  const lantern = lightScene(scene);
  const route = createTunnelRoute(handoff.position, handoff.velocity);
  const ground = createTunnelGround(route, handoff.position);
  const effects = createTunnelEffects(route);
  const rider = createRider(handoff, gopher);
  const updateCamera = makeCameraUpdate(handoff);
  const shadow = new Group();
  const disposeShadow = contactShadow(shadow);
  scene.add(ground.root, effects.root, shadow, gopher.root);

  return {
    scene,
    update(seconds: number, camera: PerspectiveCamera): void {
      const t = Math.max(0, Math.min(cinematicTunnelSeconds, seconds));
      route.sample(t, rider.point, rider.speed);
      rider.update(t);
      ground.update(t, rider.point.z);
      effects.update(t);
      const height = rider.point.y - route.surface;
      shadow.visible = height >= 0;
      shadow.position.set(rider.point.x, route.surface, rider.point.z);
      shadow.scale.setScalar(0.78 + Math.max(0, height) * 0.54);

      lantern.position.copy(rider.point);
      lantern.position.x += 0.95;
      lantern.position.y += 0.75;
      lantern.intensity = 1.9 * tunnelFade(0.4, 1.15, t) * (1 - tunnelFade(5.65, 6.5, t));
      updateCamera(camera, rider.point, t);
    },
    dispose(): void {
      if (gopher.root.parent === scene) scene.remove(gopher.root);
      for (const root of [ground.root, effects.root, shadow])
        root.traverse((node) => {
          if (isMesh(node)) disposeMesh(node);
          else if (isSprite(node)) node.material.dispose();
        });
      disposeShadow();
      ground.texture?.dispose();
      effects.texture?.dispose();
    },
  };
}
