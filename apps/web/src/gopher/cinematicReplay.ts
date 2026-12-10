/** The flight film: continuous pose, camera, weather and impact choreography. */
import {
  daylightCameo,
  dinosaurCameo,
  dinosaurLandingAllowed,
  dinosaurLandingSeconds,
  extendApex,
  type ApexCameoId,
} from "../sponsors/apex/apexGagTiming";
import type { RescueGagId } from "../sponsors/landingGagPolicy";
import { dinosaurLandingAct } from "../sponsors/optionalReplayGags";
import { mountOptionalGag } from "../sponsors/mountOptionalGag";
import { mountReplayGag } from "../sponsors/apex/apexReplayGag";
import { createDaylightGagSky } from "../sponsors/apex/daylightGagSky";
import type { OceanCameo } from "./oceanRescue";
import { flightReplayAudio } from "../audio/flightReplayAudio";
import { createScoredCinematicRoute } from "./scoredCinematicRoute";
import {
  AmbientLight,
  DirectionalLight,
  Euler,
  HemisphereLight,
  InstancedMesh,
  LineSegments,
  Mesh,
  Points,
  Quaternion,
  Scene,
  Vector3,
  type PerspectiveCamera,
  type Object3D,
  Group,
  type BufferGeometry,
  type Material,
} from "three";
import { cinematicApproach } from "./cinematicApproach";
import {
  apexOrbit,
  cinematicContactSeconds,
  cinematicOffset,
  createCinematicRoute,
  fade,
  type CinematicAngle,
  type FlightFrame,
  heightBands,
} from "./cinematicFlight";
import { createTerrainRescue } from "./terrainRescue";
import { createNeonTrail } from "./cinematicTrail";
import { cinematicEarth, type GeographicFlight } from "./cinematicEarth";
import { cinematicWeather } from "./cinematicWeather";
import type { WildTerrain } from "./wildLandingTerrain";
import type { GopherModel } from "./gopherModel";

export interface CinematicHandoff {
  position: Vector3;
  rotation: Quaternion;
  velocity: Vector3;
  cameraPosition: Vector3;
  cameraDirection: Vector3;
}

const cues = [
  { at: 0.0, clip: "SupermanBoth", start: 0.72, end: 0.92, aim: true },
  { at: 1.7, clip: "Wingsuit", start: 0.17, end: 0.74, aim: true },
  { at: 3.15, clip: "Tumble", start: 0.04, end: 0.92, aim: false },
  { at: 4.35, clip: "SupermanOne", start: 0.16, end: 0.81, aim: true },
  { at: 6.14, clip: "BarrelRoll", start: 0.14, end: 0.9, aim: false },
  { at: 7.8, clip: "SupermanBoth", start: 0.17, end: 0.83, aim: true },
  { at: 10.15, clip: "Airplane", start: 0.2, end: 0.79, aim: true },
  { at: 12.16, clip: "Dive", start: 0.21, end: 0.81, aim: true },
  {
    at: cinematicContactSeconds,
    clip: "Crash",
    start: 0.03,
    end: 0.92,
    aim: false,
  },
] as const;

function actionIndex(seconds: number): number {
  let index = 0;
  for (const [i, cue] of cues.entries()) {
    if (seconds < cue.at) break;
    index = i;
  }
  return index;
}
function sampleAction(seconds: number) {
  const index = actionIndex(seconds);
  const cue = cues[index] ?? cues[0];
  const prior = cues[index - 1];
  const next = cues[index + 1]?.at ?? cue.at + 1.15;
  const progress = fade(cue.at, next, seconds);
  const change = fade(cue.at, cue.at + (cue.clip === "Crash" ? 0.1 : 0.3), seconds);
  return {
    clip: cue.clip,
    frame: cue.start + (cue.end - cue.start) * progress,
    from: prior ? { clip: prior.clip, progress: prior.end, weight: 1 - change } : undefined,
    gaze: (cue.aim ? change : 0) + (prior?.aim ? 1 - change : 0),
  };
}

function cinematographer(handoff: CinematicHandoff, fov: number) {
  const fromTarget = handoff.cameraPosition.clone().addScaledVector(handoff.cameraDirection, 5);
  const desired = new Vector3();
  const offset = new Vector3();
  const drift = new Vector3();
  const eye = new Vector3();
  const target = new Vector3();
  const lead = new Vector3();
  let last = 0;
  let holding = false;
  return (
    camera: PerspectiveCamera,
    frame: FlightFrame,
    replayTime: number,
    subject: Vector3,
    tangent: Vector3,
    angle: CinematicAngle,
    earth: number,
  ): void => {
    const seconds = frame.time;
    cinematicOffset(desired, seconds, angle);
    desired.y += earth * 5.8;
    if (replayTime < 0.06 && !holding) offset.copy(handoff.cameraPosition).sub(handoff.position);
    const dt = Math.max(1 / 120, Math.min(0.08, replayTime - last));
    last = replayTime;
    const damping = 1 - Math.exp(-dt * 3.1);
    const yawA = Math.atan2(offset.x, offset.z);
    const yawB = Math.atan2(desired.x, desired.z);
    const yawDelta = Math.atan2(Math.sin(yawB - yawA), Math.cos(yawB - yawA));
    const yaw = yawA + yawDelta * damping;
    const radiusA = Math.hypot(offset.x, offset.z);
    const radius = radiusA + (Math.hypot(desired.x, desired.z) - radiusA) * damping;
    if (!frame.hovering)
      offset.set(
        Math.sin(yaw) * radius,
        offset.y + (desired.y - offset.y) * damping,
        Math.cos(yaw) * radius,
      );

    const intro = fade(0, 0.62, replayTime);
    if (frame.hovering) apexOrbit(desired, offset, frame.hold);
    else desired.copy(offset);
    holding = frame.hovering;
    const contact = fade(cinematicContactSeconds - 0.42, cinematicContactSeconds + 0.48, seconds);
    drift.copy(subject).sub(handoff.position);
    eye
      .copy(handoff.cameraPosition)
      .add(drift)
      .lerp(desired.add(subject), frame.hovering ? 1 : intro);
    target
      .copy(fromTarget)
      .add(drift)
      .lerp(
        lead.copy(subject).addScaledVector(tangent, frame.hovering ? 0 : (1 - contact) * 0.33),
        intro,
      );
    target.y += intro * 0.26;
    camera.position.copy(eye);
    camera.lookAt(target);
    const lens = (angle === "Wide" ? 48 : 39 - contact * 4.5) + earth * 6;
    camera.fov += (fov + (lens - fov) * intro - camera.fov) * damping;
    camera.far = 174;
    camera.updateProjectionMatrix();
  };
}

type Renderable = Object3D & {
  geometry: BufferGeometry;
  material: Material | Material[];
};
function isArt(node: Object3D): node is Renderable {
  return node instanceof Mesh || node instanceof Points || node instanceof LineSegments;
}

function disposableScene(scene: Scene): void {
  scene.traverse((node) => {
    if (!isArt(node)) return;
    node.geometry.dispose();
    if (Array.isArray(node.material))
      node.material.forEach((coat) => {
        coat.dispose();
      });
    else node.material.dispose();
    if (node instanceof InstancedMesh) node.dispose();
  });
}

/** Own a film scene while moving the same model out of, and later back into, the launcher scene. */
export function createCinematicReplay(
  gopher: GopherModel,
  handoff: CinematicHandoff,
  input: GeographicFlight & {
    arrivalTerrain?: WildTerrain;
    rescuePreview?: boolean;
    apexCameo?: ApexCameoId | undefined;
    oceanCameo?: OceanCameo | undefined;
    rescueGag?: RescueGagId | undefined;
  },
  cameraFov: number,
  launchScene: Scene,
  launcherRoot: Object3D,
) {
  const route = extendApex(
    input.track
      ? createScoredCinematicRoute(handoff.position, input.track)
      : createCinematicRoute(handoff.position, input),
    input.apexCameo,
  );
  const scene = new Scene();
  scene.background = launchScene.background;
  scene.backgroundRotation.copy(launchScene.backgroundRotation);
  scene.backgroundIntensity = launchScene.backgroundIntensity;
  const borrowed = new Group();
  const foreground = launchScene.children.find((node) => node.name.endsWith("diorama foreground"));
  const borrowedGround = foreground?.clone(true);
  if (borrowedGround) borrowed.add(borrowedGround);

  const launcherParent = launcherRoot.parent;
  borrowed.add(launcherRoot);
  scene.add(borrowed);
  scene.add(gopher.root);
  const ambient = new AmbientLight(0xf6e7d5, 0.4);
  const sky = new HemisphereLight(0xc9e4fe, 0x79664e, 1.8);
  const key = new DirectionalLight(0xffdcaa, 2.3);
  key.position.set(-3, 8, 4);
  const rim = new DirectionalLight(0xb7ddff, 1.5);
  rim.position.set(4, 4, -5);
  scene.add(ambient, sky, key, rim);
  const launchHeight = route.altitude(0);
  const landingHeight = route.altitude(cinematicContactSeconds);
  const atmosphereStart = scene.children.length;
  const earth =
    route.apexHeight - Math.min(launchHeight, landingHeight) >= 0.35
      ? cinematicEarth(scene, input)
      : undefined;
  const weather = cinematicWeather(scene, route);
  const backgroundLayers = scene.children.slice(atmosphereStart);
  const water = input.arrivalTerrain === "ocean";
  const rescue = createTerrainRescue(
    scene,
    route.touchdown,
    Boolean(route.scored || input.rescuePreview),
    input.arrivalTerrain,
    { cameo: input.oceanCameo, replacement: input.rescueGag },
  );
  const cameo = input.apexCameo && mountReplayGag(input.apexCameo, gopher, scene, route);
  const prehistoric = mountDinosaurLanding(
    scene,
    route,
    input.apexCameo,
    input.arrivalTerrain,
    Boolean(cameo),
  );
  const impactAt = route.playbackTime(cinematicContactSeconds);
  const rescueDelay = prehistoric ? dinosaurLandingSeconds : 0;
  const audio = flightReplayAudio(
    route,
    input.arrivalTerrain,
    Boolean(rescue),
    impactAt,
    rescueDelay,
  );
  const approachStart = scene.children.length;
  const approach = cinematicApproach(scene, route, input.arrivalTerrain);
  backgroundLayers.push(...scene.children.slice(approachStart));
  const daylight =
    input.apexCameo && daylightCameo(input.apexCameo) ? createDaylightGagSky(scene) : undefined;
  const normalFog = scene.fog;
  const hiddenLayers = new Set<Object3D>();
  function restoreWeather(): void {
    if (!daylight) return;
    for (const layer of hiddenLayers) layer.visible = true;
    hiddenLayers.clear();
    scene.fog = normalFog;
  }
  function controlDaylight(seconds: number, camera: PerspectiveCamera): void {
    if (!daylight) return;
    const showing = cameo?.daylightAt(seconds) === true;
    daylight(showing, camera);
    if (!showing) return;
    for (const layer of backgroundLayers) {
      if (!layer.visible) continue;
      hiddenLayers.add(layer);
      layer.visible = false;
    }
    scene.fog = null;
  }
  const shoot = cinematographer(handoff, cameraFov);
  const tangent = new Vector3();
  const pastTangent = new Vector3();
  const trail = createNeonTrail(scene, (seconds, position) => {
    route.sample(seconds, position, pastTangent);
  });
  const attitude = new Euler(0, Math.PI, 0, "YXZ");
  const rotation = new Quaternion();
  function updateLanding(seconds: number, pathTime: number, camera: PerspectiveCamera): void {
    const age = seconds - impactAt;
    rescue?.update(age - rescueDelay, gopher, camera);
    approach(pathTime, gopher.root.position, camera);
    prehistoric?.update(age < rescueDelay ? age : -1, camera);
  }
  function syncLaunchBackground(): void {
    // A late panorama can still replace the launch fallback during the low part of the film.
    scene.background = launchScene.background;
    scene.backgroundRotation.copy(launchScene.backgroundRotation);
    scene.backgroundIntensity = launchScene.backgroundIntensity;
    if (borrowedGround && foreground) borrowedGround.visible = foreground.visible;
  }
  return {
    scene,
    route,
    rescueDelay,
    update(seconds: number, camera: PerspectiveCamera, angle: CinematicAngle): void {
      const frame = route.frame(seconds);
      const pathTime = frame.time;
      route.sample(pathTime, gopher.root.position, tangent);
      if (water)
        gopher.root.position.y -=
          0.35 * fade(cinematicContactSeconds, cinematicContactSeconds + 0.5, pathTime);
      if (seconds > 0.001) {
        const sample = sampleAction(pathTime);
        const hover = frame.hovering
          ? fade(0, 0.17, frame.hold) * (1 - fade(0.8, 1, frame.hold))
          : 0;
        if (hover > 0) {
          gopher.pose("Airplane", 0.22 + 0.54 * frame.hold, {
            clip: sample.clip,
            progress: sample.frame,
            weight: 1 - hover,
          });
        } else {
          gopher.pose(sample.clip, sample.frame, sample.from);
        }
        const crash = fade(cinematicContactSeconds, cinematicContactSeconds + 0.18, pathTime);
        const settle = fade(cinematicContactSeconds, cinematicContactSeconds + 0.72, pathTime);
        attitude.x = -Math.asin(tangent.y) * (1 - crash) - crash * (0.3 + settle * 0.58);
        if (!route.scored) gopher.root.position.z -= settle * 0.7;
        attitude.z = crash * 0.12 + hover * Math.sin(frame.hold * Math.PI * 2) * 0.48;
        attitude.y =
          Math.atan2(tangent.x, tangent.z) + hover * Math.sin(frame.hold * Math.PI) * 0.5;
        gopher.root.quaternion
          .copy(handoff.rotation)
          .slerp(rotation.setFromEuler(attitude), fade(0, 0.32, seconds));
        gopher.aimHeadAlong(tangent, sample.gaze * (1 - hover) * fade(0.06, 0.42, seconds));
      }
      const height = route.altitude(pathTime);
      // The real geography follows the engine track; altitude clearance controls only the cut.
      const t = Math.min(1, pathTime / cinematicContactSeconds);
      const separation = height - (launchHeight + (landingHeight - launchHeight) * t);
      const globe = earth?.update(pathTime, height, separation, gopher.root.position) ?? 0;
      restoreWeather();
      syncLaunchBackground();
      shoot(camera, frame, seconds, gopher.root.position, tangent, angle, globe);
      const flash = weather.update(pathTime, gopher.root.position, camera, globe);
      cameo?.update(seconds, camera);
      audio.update(seconds, frame, height);
      const storm =
        fade(heightBands.storm, 25, height) * (1 - fade(33, heightBands.atmosphere, height));
      ambient.intensity = 0.4 - storm * 0.17 + flash * 0.55;
      key.intensity = 2.3 - storm * 0.95 + flash * 0.6;
      updateLanding(seconds, pathTime, camera);
      controlDaylight(seconds, camera);
      trail.update(
        pathTime,
        camera,
        1 - fade(cinematicContactSeconds, cinematicContactSeconds + 0.7, pathTime),
      );
    },
    dispose(): void {
      rescue?.dispose?.();
      audio.dispose();
      cameo?.dispose();
      prehistoric?.dispose();
      scene.remove(gopher.root, borrowed);
      launcherParent?.add(launcherRoot);
      earth?.dispose();
      weather.dispose();
      trail.dispose();
      disposableScene(scene);
    },
  };
}

function mountDinosaurLanding(
  scene: Scene,
  route: ReturnType<typeof extendApex>,
  cameo: ApexCameoId | undefined,
  terrain: WildTerrain | undefined,
  flightReady: boolean,
) {
  if (cameo !== dinosaurCameo || !flightReady || !dinosaurLandingAllowed(terrain)) return;
  const create = dinosaurLandingAct.peek();
  return create && mountOptionalGag(() => create(scene, route.touchdown), scene);
}
