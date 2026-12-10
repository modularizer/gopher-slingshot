/** Follow the growing tunnel, then reuse the terrain pickup after the exit. */
import { tunnelReplayAudio } from "../audio/tunnelReplayAudio";
import type { TunnelCameo } from "../sponsors/cameoSchedule";
import type { RescueGagId } from "../sponsors/landingGagPolicy";
import { mountTunnelAct } from "./tunnelReplayAct";
import { optionalReplayGags } from "../sponsors/optionalReplayGags";
import { mountOptionalGag } from "../sponsors/mountOptionalGag";
import { DIG_CAMEO_EXTRA_SECONDS } from "../sponsors/dig/mintTiming";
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
import { createDigExitSet } from "./digExitSet";
import { contactShadow } from "./dioramaFloor";
import type { GopherModel } from "./gopherModel";
import {
  createOceanDigEmergence,
  oceanDigBreachSeconds,
  oceanDigSurfaceSeconds,
} from "./oceanDigEmergence";
import { createTerrainRescue } from "./terrainRescue";
import type { OceanCameo } from "./oceanRescue";
import type { WildTerrain } from "./wildLandingTerrain";
import { createTunnelEffects } from "./cinematicTunnelEffects";
import { createTunnelGround } from "./cinematicTunnelGround";
import {
  cinematicTunnelSeconds,
  createTunnelRoute,
  tunnelClimbSeconds,
  tunnelFade,
  tunnelLandSeconds,
  tunnelPopSeconds,
  type TunnelRoute,
} from "./cinematicTunnelPath";

export { cinematicTunnelSeconds, tunnelChapter } from "./cinematicTunnelPath";

export function digRescueContact(terrain?: WildTerrain): number {
  return terrain === "ocean" ? oceanDigSurfaceSeconds : tunnelLandSeconds;
}

function frameExit(
  camera: PerspectiveCamera,
  point: Vector3,
  seconds: number,
  local: Vector3,
  focus: Vector3,
) {
  const blend = tunnelFade(tunnelPopSeconds + 0.07, tunnelLandSeconds + 0.46, seconds);
  if (blend <= 0) return;
  local.copy(camera.position).sub(point);
  const from = Math.atan2(local.x, local.z);
  const to = -0.49;
  const theta = from + (to - from) * blend;
  const radius = Math.hypot(local.x, local.z) * (1 - blend) + 7.3 * blend;
  const pitch = local.y + (2.55 - local.y) * blend;
  camera.position.set(
    point.x + Math.sin(theta) * radius,
    point.y + pitch,
    point.z + Math.cos(theta) * radius,
  );
  focus.copy(point);
  focus.y += 0.42;
  camera.lookAt(focus);
}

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

function landExit(
  route: TunnelRoute,
  terrain: WildTerrain | undefined,
  cameo: "mint" | OceanCameo | undefined,
) {
  if (!terrain || terrain === "ocean") return { exit: undefined, mint: undefined };
  const exit = createDigExitSet(route, terrain);
  const anchor = new Vector3(route.end.x, route.surface, route.end.z);
  const create = cameo === "mint" ? optionalReplayGags.mint.peek() : undefined;
  const mint = create ? mountOptionalGag(() => create(anchor, route.exit)) : undefined;
  return { exit, mint };
}

function tunnelExitArt(
  scene: Scene,
  route: TunnelRoute,
  gopher: GopherModel,
  terrain: WildTerrain | undefined,
  cameo: "mint" | OceanCameo | undefined,
  replacement?: RescueGagId,
) {
  const ocean = terrain === "ocean" ? createOceanDigEmergence(route, gopher) : undefined;
  const touchdown = ocean?.touchdown ?? new Vector3(route.end.x, route.surface + 0.19, route.end.z);
  const { exit, mint } = landExit(route, terrain, cameo);
  const rescue = createTerrainRescue(scene, touchdown, true, terrain, {
    cameo: cameo === "mint" ? undefined : cameo,
    replacement,
  });
  if (ocean) scene.add(ocean.root);
  if (exit) scene.add(exit.root);
  if (mint) scene.add(mint.root);
  return { ocean, touchdown, exit, rescue, mint };
}

/** Prepare the cutaway once; updates are deterministic and can be scrubbed or replayed. */
export function createCinematicTunnel(
  gopher: GopherModel,
  handoff: TunnelHandoff,
  terrain?: WildTerrain,
  cameraFov = 37,
  cameraFar = 38,
  cameo?: "mint" | OceanCameo,
  replacement?: RescueGagId,
  midway?: TunnelCameo,
) {
  const scene = new Scene();
  scene.background = new Color(0xb3c2b4);
  const fog = new Fog(0xb3c2b4, 10, 30);
  scene.fog = fog;
  const lantern = lightScene(scene);
  const route = createTunnelRoute(handoff.position, handoff.velocity);
  const ground = createTunnelGround(route, handoff.position);
  const midwayAct = mountTunnelAct(scene, route, midway);
  const { ocean, touchdown, exit, rescue, mint } = tunnelExitArt(
    scene,
    route,
    gopher,
    terrain,
    cameo,
    replacement,
  );
  const contact = digRescueContact(terrain);
  const audio = tunnelReplayAudio(terrain, contact);
  const rescueDelay = mint ? DIG_CAMEO_EXTRA_SECONDS : 0;
  const cool = new Color(0x176179);
  const exitOffset = new Vector3();
  const exitFocus = new Vector3();
  const effects = createTunnelEffects(route);
  const rider = createRider(handoff, gopher);
  const updateCamera = makeCameraUpdate(handoff);
  const shadow = new Group();
  const disposeShadow = contactShadow(shadow);
  scene.add(ground.root, effects.root, shadow, gopher.root);

  function updateWater(
    waterScene: ReturnType<typeof createOceanDigEmergence>,
    seconds: number,
    camera: PerspectiveCamera,
  ): void {
    waterScene.update(seconds, camera);
    const water =
      tunnelFade(oceanDigBreachSeconds - 0.15, oceanDigBreachSeconds + 0.45, seconds) *
      (1 - tunnelFade(waterScene.waterline - 0.04, waterScene.waterline + 0.25, camera.position.y));
    fog.color.setHex(0xb3c2b4).lerp(cool, water);
    fog.near = 10 - water * 6.6;
    fog.far = 30 - water * 12;
    rescue?.update(seconds >= contact ? seconds - contact : -1, gopher, camera);
  }

  function setStage(seconds: number, camera: PerspectiveCamera): void {
    const far = terrain && seconds >= tunnelPopSeconds - 0.3 ? 115 : cameraFar;
    if (camera.fov !== cameraFov || camera.far !== far) {
      camera.fov = cameraFov;
      camera.far = far;
      camera.updateProjectionMatrix();
    }
    const exterior = exit?.update(seconds);
    ground.root.visible = !exterior && (!ocean || seconds < tunnelPopSeconds + 0.12);
    effects.root.visible = !ocean || seconds < tunnelPopSeconds - 0.08;
  }

  return {
    scene,
    touchdown,
    exit: route.exit,
    update(seconds: number, camera: PerspectiveCamera): void {
      const t = Math.max(0, Math.min(cinematicTunnelSeconds, seconds));
      setStage(seconds, camera);
      route.sample(t, rider.point, rider.speed);
      rider.update(t);
      audio.update(seconds);
      ground.update(t, rider.point.z);
      effects.update(t);
      midwayAct?.update(t);

      lantern.position.copy(rider.point);
      lantern.position.x += 0.95;
      lantern.position.y += 0.75;
      lantern.intensity = 1.9 * tunnelFade(0.4, 1.15, t) * (1 - tunnelFade(5.65, 6.5, t));
      updateCamera(camera, rider.point, t);
      midwayAct?.frame(camera, rider.point, t, cameraFov);
      if (ocean) updateWater(ocean, seconds, camera);
      else if (terrain) {
        frameExit(camera, rider.point, seconds, exitOffset, exitFocus);
        mint?.update(seconds - contact, gopher, camera);
        rescue?.update(seconds - contact - rescueDelay, gopher, camera);
      }
      const height = gopher.root.position.y - route.surface;
      shadow.visible = (!ocean || seconds < oceanDigBreachSeconds - 0.15) && height >= 0;
      shadow.position.set(gopher.root.position.x, route.surface, gopher.root.position.z);
      shadow.scale.setScalar(0.78 + Math.max(0, height) * 0.54);
    },
    dispose(): void {
      audio.dispose();
      midwayAct?.dispose();
      mint?.dispose();
      rescue?.dispose?.();
      if (gopher.root.parent === scene) scene.remove(gopher.root);
      if (ocean) {
        ocean.root.removeFromParent();
        ocean.dispose();
      }
      scene.traverse((node) => {
        if (isMesh(node)) disposeMesh(node);
        else if (isSprite(node)) node.material.dispose();
      });
      disposeShadow();
      ground.texture?.dispose();
      effects.texture?.dispose();
    },
  };
}
