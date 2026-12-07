/** Scored rescue epilogues run on their own clock after the flight has already landed. */
import {
  CircleGeometry,
  Group,
  Mesh,
  PerspectiveCamera,
  Quaternion,
  ShaderMaterial,
  Vector3,
  type Object3D,
  type Scene,
} from "three";
import { fade } from "./cinematicFlight";
import type { RescueGagId } from "../sponsors/landingGagPolicy";
import { optionalReplayGags } from "../sponsors/optionalReplayGags";
import { mountOptionalGag } from "../sponsors/mountOptionalGag";
import { buildDryOpenRescue } from "./dryOpenRescue";
import { buildForestMountainRescue } from "./forestMountainRescue";
import type { GopherModel } from "./gopherModel";
import {
  createOceanRescue,
  oceanRescueDelay,
  oceanRescueSeconds,
  type OceanCameo,
} from "./oceanRescue";
import { buildSnowRescue } from "./snowRescue";
import type { RescueAct } from "./terrainRescueKit";
import type { WildTerrain } from "./wildLandingTerrain";

const revealAt = 0.72;
const chapters = {
  ocean: "Ocean rescue",
  forest: "Forest ranger rescue",
  dry: "Desert medic rescue",
  open: "Farm rescue",
  mountain: "Mountain rescue",
  snow: "Ski patrol rescue",
} satisfies Record<WildTerrain, string>;

export function rescueEpilogue(enabled: boolean, terrain?: WildTerrain, cameo?: OceanCameo) {
  return enabled && terrain
    ? {
        extraSeconds: oceanRescueSeconds + (terrain === "ocean" ? oceanRescueDelay(cameo) : 0),
        chapter: chapters[terrain],
      }
    : undefined;
}

export function rescueChapter(enabled: boolean, terrain: WildTerrain | undefined, elapsed: number) {
  return elapsed >= revealAt ? rescueEpilogue(enabled, terrain)?.chapter : undefined;
}

const cameraRail = {
  forest: [-3.9, 2.25, 6.2],
  dry: [-3.15, 1.95, 5.7],
  open: [-3.05, 1.95, 5.35],
  mountain: [-3.2, 3.2, 7.45],
  snow: [-3.7, 2.05, 6.6],
} as const;

type Land = keyof typeof cameraRail;

function buildAct(terrain: Land): RescueAct {
  if (terrain === "snow") return buildSnowRescue();
  if (terrain === "forest" || terrain === "mountain") return buildForestMountainRescue(terrain);
  return buildDryOpenRescue(terrain);
}

const grounding = {
  forest: [
    ["Forest ranger rescue ATV", 1.28],
    ["Forest winched rescue stretcher", 0.77],
  ],
  dry: [["dry-rescue-medic-jeep", 1.42]],
  open: [
    ["open-rescue-farm-tractor", 1.08],
    ["open-rescue-hay-cart", 0.86],
  ],
  mountain: [["Mountain rescue high anchor ledge", 1.3]],
  snow: [
    ["ski-patrol-snowmobile", 1.15],
    ["ski-patrol-rescue-toboggan", 0.83],
  ],
} as const;

function equipmentShadows(root: Group, terrain: Land) {
  const supports: Array<{ actor: Object3D; pad: Mesh; radius: number }> = [];
  for (const [name, radius] of grounding[terrain]) {
    const actor = root.getObjectByName(name);
    if (!actor) continue;
    const geometry = new CircleGeometry(1, 24);
    const coat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { strength: { value: 0.42 } },
      vertexShader: `
        varying vec2 p;
        void main() {
          p = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `
        varying vec2 p;
        uniform float strength;
        void main() {
          float edge = 1. - smoothstep(.17, 1., length(p));
          gl_FragColor = vec4(.06, .075, .085, strength * edge);
          #include <colorspace_fragment>
        }`,
    });
    const pad = new Mesh(geometry, coat);
    pad.rotation.x = -Math.PI / 2;
    pad.renderOrder = 1;
    root.add(pad);
    supports.push({ actor, pad, radius });
  }
  const center = new Vector3();
  const aim = new Quaternion();
  const axis = new Vector3(1, 0, 0);
  const heading = new Vector3();
  return () => {
    for (const { actor, pad, radius } of supports) {
      actor.getWorldPosition(center);
      root.worldToLocal(center);
      pad.visible = actor.visible && Math.abs(center.x) < 11;
      pad.position.set(center.x, -0.157, center.z);
      pad.scale.set(radius * 1.18, radius * 0.76, 1);
      heading.copy(axis).applyQuaternion(actor.getWorldQuaternion(aim));
      pad.rotation.z = Math.atan2(-heading.z, heading.x);
    }
  };
}

function rescueCamera(terrain: Land, touchdown: Vector3) {
  const eye = new Vector3();
  const target = new Vector3();
  const look = new PerspectiveCamera();
  return (elapsed: number, position: Vector3, camera: PerspectiveCamera): void => {
    const [x, y, z] = cameraRail[terrain];
    const settle = fade(0.75, 3.2, elapsed);
    const cameraBlend = fade(0.52, 1.55, elapsed);
    const follow = fade(3.3, 5.4, elapsed) * 0.95;
    const isMountain = terrain === "mountain";
    const portrait = camera.aspect < 0.88;
    const farmProfile = portrait && terrain === "open" ? fade(1.45, 2.65, elapsed) : 0;
    eye
      .set(
        x + settle * 1.45 + position.x * follow - 1.42 * farmProfile,
        y + Math.max(0, position.y) * (isMountain ? 0.61 : 0.31),
        z + position.z * follow,
      )
      .add(touchdown);
    target
      .set(
        position.x * (0.15 + follow) + 0.84 * farmProfile,
        (isMountain ? 1.23 : 0.66) + Math.max(0, position.y) * 0.73,
        position.z * (0.15 + follow),
      )
      .add(touchdown);
    look.position.copy(eye);
    look.lookAt(target);
    camera.position.lerp(eye, cameraBlend);
    camera.quaternion.slerp(look.quaternion, cameraBlend);
    const fov = isMountain ? 49 : 38;
    camera.fov += (fov + (portrait ? 8 : 0) - camera.fov) * cameraBlend;
    camera.updateProjectionMatrix();
  };
}

function stageLandRescue(scene: Scene, touchdown: Vector3, terrain: Land) {
  let act: RescueAct | undefined;
  let drawShadows: (() => void) | undefined;
  const proxy = new Group();
  const filmPickup = rescueCamera(terrain, touchdown);
  const upright = new Quaternion();
  const axis = new Vector3(0, 1, 0);

  return {
    update(elapsed: number, gopher: GopherModel, camera: PerspectiveCamera): void {
      if (elapsed < 0.54) {
        if (act) act.root.visible = false;
        return;
      }
      if (!act) {
        act = buildAct(terrain);
        act.root.position.copy(touchdown);
        scene.add(act.root);
        drawShadows = equipmentShadows(act.root, terrain);
      }
      act.root.visible = true;
      proxy.position.copy(gopher.root.position).sub(touchdown);
      proxy.quaternion.identity();
      act.update(elapsed, proxy);
      drawShadows?.();
      gopher.root.position.copy(proxy.position).add(touchdown);
      const uprightMix = fade(0.65, 1.65, elapsed);
      if (uprightMix > 0) {
        upright.setFromAxisAngle(axis, -0.28).multiply(proxy.quaternion);
        gopher.root.quaternion.slerp(upright, uprightMix);
        gopher.pose("Idle", (elapsed * 0.33) % 1, {
          clip: "Crash",
          progress: 1,
          weight: 1 - uprightMix,
        });
      }

      filmPickup(elapsed, proxy.position, camera);
    },
  };
}

interface TerrainRescue {
  update(seconds: number, gopher: GopherModel, camera: PerspectiveCamera): void;
  dispose?: () => void;
}

/** Keep the ocean film intact; land sets only allocate their meshes as the pickup begins. */
export function createTerrainRescue(
  scene: Scene,
  touchdown: Vector3,
  enabled: boolean,
  terrain?: WildTerrain,
  options?: { cameo?: OceanCameo | undefined; replacement?: RescueGagId | undefined },
): TerrainRescue | undefined {
  if (!enabled || !terrain) return;
  const special = options?.replacement;
  const create =
    special && (special === "ufo-rescue" ? terrain === "ocean" : terrain === "forest")
      ? optionalReplayGags[special].peek()
      : undefined;
  const planned = create ? mountOptionalGag(() => create(scene, touchdown), scene) : undefined;
  if (planned) return planned;
  if (terrain === "ocean") return createOceanRescue(scene, touchdown, options);
  return stageLandRescue(scene, touchdown, terrain);
}
