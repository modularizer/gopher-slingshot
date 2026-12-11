/** Handoff from the live launcher into an authored film, with a practical cloud or dust wipe. */
import { apexCameoOf, oceanCameoOf, tunnelCameoOf } from "../sponsors/cameoSchedule";
import { optionalLandingCut } from "./optionalLandingCut";
import {
  allowedLandingGags,
  isScoredOceanCut,
  landingCutId,
  landingCutLeadSeconds,
  landingGagSeconds,
  rescueGagId,
  rescueGagSeconds,
  type LandingCutId,
} from "../sponsors/landingGagPolicy";
import {
  airGagExtra,
  daylightCameo,
  airGagAnchor,
  dinosaurCameo,
  dinosaurLandingAllowed,
  dinosaurLandingSeconds,
} from "../sponsors/apex/apexGagTiming";
import { DIG_CAMEO_EXTRA_SECONDS } from "../sponsors/dig/mintTiming";
import { Vector3, type Object3D, type PerspectiveCamera, type Scene } from "three";
import {
  flightRuntime,
  cinematicContactSeconds,
  cinematicFlightSeconds,
  fade,
  flightChapter,
  type CinematicAngle,
  type CinematicRoute,
} from "./cinematicFlight";
import { createCinematicReplay, type CinematicHandoff } from "./cinematicReplay";
import {
  cinematicTunnelSeconds,
  createCinematicTunnel,
  digRescueContact,
  tunnelChapter,
} from "./cinematicTunnel";
import { tunnelPopSeconds, tunnelLandSeconds } from "./cinematicTunnelPath";
import { oceanDigBreachSeconds, oceanDigSurfaceSeconds } from "./oceanDigEmergence";
import {
  digLandingPhotoFrame,
  flightPhotoContact,
  flightPhotoFrame,
  landingPhotoAnchor,
  landingPhotoRotation,
  tunnelPhotoFrame,
  type LandingPhotoFrame,
} from "./landingPhotoFrame";
import { rescueChapter, rescueEpilogue } from "./terrainRescue";
import { scoredFilmSeconds } from "./scoredCinematicRoute";
import { closeupDuration } from "./gopherFlight";
import type { GopherModel } from "./gopherModel";
import { exitPose, type LaunchPresentation } from "./launchPresentation";
import type { LaunchCue } from "./launcherMotion";

export function spliceSeconds(cue: LaunchCue, shot: LaunchPresentation): number {
  const short = closeupDuration(cue, shot.mode);
  if (!shot.cinematic) return short;
  if (shot.mode === "flight") return cue.detachSeconds;
  return Math.min(short, cue.detachSeconds + 0.25);
}

function filmSeconds(
  mode: LaunchPresentation["mode"],
  film: Parameters<typeof flightRuntime>[0],
): number {
  if (mode === "tunnel") return cinematicTunnelSeconds;
  return film.track ? scoredFilmSeconds(film.track) : flightRuntime(film);
}

function rescueEnabled(shot: LaunchPresentation): boolean {
  return Boolean(
    shot.rescuePreview || (shot.mode === "tunnel" ? shot.arrival : shot.cinematic?.track),
  );
}

function landingCutForShot(shot: LaunchPresentation) {
  const cut = landingCutId(shot.cameo);
  if (shot.mode === "tunnel") {
    if (!shot.arrival || !cut) return;
    return allowedLandingGags(shot.arrivalTerrain).includes(cut) ? cut : undefined;
  }
  if (isScoredOceanCut(cut) && (shot.arrivalTerrain !== "ocean" || !shot.cinematic?.track))
    return undefined;
  return cut;
}

/** Begin under water after the seabed breach, or at ground contact after the pop-out. */
export function digLandingCutTiming(cut: LandingCutId): { at: number; from: number } {
  return isScoredOceanCut(cut)
    ? { at: oceanDigBreachSeconds + 0.36, from: 0 }
    : { at: tunnelLandSeconds + 0.12, from: 0.8 };
}

export function presentationSeconds(
  cue: LaunchCue,
  scheduled: LaunchPresentation,
  missedOptionalLanding = false,
): number {
  const shot = missedOptionalLanding ? { ...scheduled, cameo: undefined } : scheduled;
  const film = shot.cinematic;
  if (!film) return spliceSeconds(cue, shot);
  const cut = landingCutForShot(shot);
  if (cut) return landingCutTotal(cue, shot, film, cut);
  return regularPresentationSeconds(cue, shot, film);
}

type Film = NonNullable<LaunchPresentation["cinematic"]>;
function landingCutTotal(
  cue: LaunchCue,
  shot: LaunchPresentation,
  film: Film,
  cut: LandingCutId,
): number {
  if (shot.mode === "tunnel") {
    const { at, from } = digLandingCutTiming(cut);
    return spliceSeconds(cue, shot) + at + landingGagSeconds[cut] - from;
  }
  const total = filmSeconds(shot.mode, { ...shot, ...film });
  return (
    spliceSeconds(cue, shot) +
    total -
    (cinematicFlightSeconds - cinematicContactSeconds) -
    landingCutLeadSeconds(cut) +
    landingGagSeconds[cut] +
    cameoSeconds(shot)
  );
}

function regularPresentationSeconds(cue: LaunchCue, shot: LaunchPresentation, film: Film): number {
  const rescue = rescueEpilogue(rescueEnabled(shot), shot.arrivalTerrain, oceanCameoOf(shot.cameo));
  const tunnel = shot.mode === "tunnel";
  const playback =
    tunnel && rescue
      ? digRescueContact(shot.arrivalTerrain) + cinematicFlightSeconds - cinematicContactSeconds
      : filmSeconds(shot.mode, { ...shot, ...film });
  const replacement = rescueGagId(shot.cameo);
  const rescueDuration = replacement ? rescueGagSeconds[replacement] : (rescue?.extraSeconds ?? 0);
  return (
    spliceSeconds(cue, shot) +
    playback +
    rescueDuration +
    cameoSeconds(shot) +
    dinosaurLandingDelay(shot)
  );
}

function dinosaurLandingDelay(shot: LaunchPresentation): number {
  return flightCameo(shot) === dinosaurCameo ? dinosaurLandingSeconds : 0;
}

function digJourneyCameo(shot: LaunchPresentation) {
  return tunnelCameoOf(shot.journeyCameo ?? shot.cameo);
}

function flightCameo(shot: LaunchPresentation) {
  const cameo = apexCameoOf(shot.journeyCameo ?? shot.cameo);
  if (cameo === dinosaurCameo && !dinosaurLandingAllowed(shot.arrivalTerrain)) return;
  return cameo;
}

function cameoSeconds(shot: LaunchPresentation): number {
  if (shot.mode === "tunnel") return shot.cameo === "mint" ? DIG_CAMEO_EXTRA_SECONDS : 0;
  return airGagExtra(flightCameo(shot));
}

function digChapter(
  seconds: number,
  terrain: LaunchPresentation["arrivalTerrain"],
  extra: number,
): string {
  const rescue = rescueChapter(true, terrain, seconds - digRescueContact(terrain) - extra);
  if (rescue) return rescue;
  if (terrain === "ocean") {
    if (seconds >= oceanDigSurfaceSeconds) return "At the surface";
    if (seconds >= oceanDigBreachSeconds + 0.28) return "Swimming up";
    if (seconds >= oceanDigBreachSeconds - 0.25) return "Breaking through the seabed";
  }
  if (terrain && seconds >= tunnelLandSeconds) return "Back on the surface";
  return tunnelChapter(seconds);
}

interface JourneyFrame {
  scene: Scene;
  title: string;
  opacity: number;
  veil: string;
  arrival: LandingPhotoFrame;
}

/** Fade only around the scene splice; never hide contact, weather or the pop-out. */
export function journeyVeil(secondsFromSplice: number, tunnel: boolean): number {
  return secondsFromSplice < 0
    ? fade(tunnel ? -0.15 : -0.52, 0, secondsFromSplice)
    : 1 - fade(0, tunnel ? 0.28 : 0.75, secondsFromSplice);
}

function beforeSpliceVelocity(cue: LaunchCue, shot: LaunchPresentation, elapsed: number): Vector3 {
  const t = Math.max(0, elapsed - cue.detachSeconds);
  const a = exitPose(shot.mode, t, shot.elevation);
  const b = exitPose(shot.mode, t + 0.003, shot.elevation);
  return new Vector3(0, (b.lift - a.lift) / 0.003, (a.distance - b.distance) / 0.003);
}

function snapshot(
  camera: PerspectiveCamera,
  model: GopherModel,
  velocity: Vector3,
): CinematicHandoff {
  return {
    position: model.root.position.clone(),
    rotation: model.root.quaternion.clone(),
    velocity,
    cameraPosition: camera.position.clone(),
    cameraDirection: camera.getWorldDirection(new Vector3()),
  };
}

/** Mount one film scene per replay. The caller restores the model to the regular scene on return. */
export function mountJourney(
  camera: PerspectiveCamera,
  gopher: GopherModel,
  shot: LaunchPresentation,
  cue: LaunchCue,
  elapsed: number,
  launchScene: Scene,
  launcherRoot: Object3D,
) {
  const film = shot.cinematic;
  if (!film) throw new Error("Missing authored replay settings");
  const handoff = snapshot(camera, gopher, beforeSpliceVelocity(cue, shot, elapsed));
  const originalPosition = camera.position.clone();
  const originalRotation = camera.quaternion.clone();
  const originalFov = camera.fov;
  const originalFar = camera.far;
  const originalNear = camera.near;
  const tunnel = shot.mode === "tunnel";
  const flight = tunnel
    ? undefined
    : createCinematicReplay(
        gopher,
        handoff,
        {
          ...shot,
          ...film,
          apexCameo: flightCameo(shot),
          oceanCameo: oceanCameoOf(shot.cameo),
          rescueGag: rescueGagId(shot.cameo),
        },
        originalFov,
        launchScene,
        launcherRoot,
      );
  const terrain = rescueEnabled(shot) ? shot.arrivalTerrain : undefined;
  const dug = tunnel
    ? createCinematicTunnel(
        gopher,
        handoff,
        terrain,
        originalFov,
        originalFar,
        shot.cameo === "mint" ? "mint" : oceanCameoOf(shot.cameo),
        rescueGagId(shot.cameo),
        digJourneyCameo(shot),
      )
    : undefined;
  const replay = flight ?? dug;
  if (!replay) throw new Error("Missing replay scene");
  const arrivalFrame = journeyArrivalFrame(flight?.route, shot, dug);
  const cut = specialLanding(shot, flight, dug, gopher, camera);
  return {
    route: flight?.route,
    get missedOptionalLanding(): boolean {
      return cut?.missed === true;
    },
    update(seconds: number, angle: CinematicAngle): JourneyFrame {
      const alternate = cut?.update(seconds);
      if (alternate) return alternate;
      replay.update(seconds, camera, angle);
      const frame = flight?.route.frame(seconds);
      return {
        scene: replay.scene,
        title:
          flight && frame
            ? flightJourneyChapter(shot, flight.route, frame, seconds, flight.rescueDelay)
            : digChapter(seconds, terrain, cameoSeconds(shot)),
        opacity: tunnel ? journeyVeil(seconds, true) : 0,
        veil: tunnel ? "#554232" : "#e4e5db",
        arrival: arrivalFrame(seconds),
      };
    },
    dispose(): void {
      if (!cut?.dispose()) replay.dispose();
      camera.position.copy(originalPosition);
      camera.quaternion.copy(originalRotation);
      camera.fov = originalFov;
      camera.far = originalFar;
      camera.near = originalNear;
      camera.updateProjectionMatrix();
    },
  };
}

function flightJourneyChapter(
  shot: LaunchPresentation,
  route: CinematicRoute,
  frame: ReturnType<CinematicRoute["frame"]>,
  seconds: number,
  delay: number,
): string {
  const elapsed = seconds - flightPhotoContact(route);
  if (delay && elapsed > 0.17 && elapsed < delay) return "Prehistoric welcome";
  return (
    rescueChapter(
      Boolean(route.scored || shot.rescuePreview),
      shot.arrivalTerrain,
      elapsed - delay,
    ) ?? replayFlightChapter(shot, route, frame)
  );
}

function replayFlightChapter(
  shot: LaunchPresentation,
  route: CinematicRoute,
  frame: ReturnType<CinematicRoute["frame"]>,
): string {
  const gag = flightCameo(shot);
  if (gag && daylightCameo(gag) && frame.hovering && frame.time === airGagAnchor(route, gag)) {
    if (gag === "cloud-cup") return "Coffee break";
    if (gag === "broom-chase") return "Broomstick chase";
    if (gag === "dinosaur-carry") return "Pterodactyl pickup";
    return gag === "window-seat" ? "Past the plane" : "Past the birds";
  }
  return flightChapter(route, frame);
}

function specialLanding(
  shot: LaunchPresentation,
  flight: ReturnType<typeof createCinematicReplay> | undefined,
  dug: ReturnType<typeof createCinematicTunnel> | undefined,
  gopher: GopherModel,
  camera: PerspectiveCamera,
) {
  const id = landingCutForShot(shot);
  if (!id) return;
  if (dug)
    return optionalLandingCut(id, digLandingCutTiming(id), gopher, camera, () => {
      dug.dispose();
    });
  if (!flight) return;
  const at = flight.route.playbackTime(cinematicContactSeconds) - landingCutLeadSeconds(id);
  return optionalLandingCut(id, { at, from: 0 }, gopher, camera, () => {
    flight.dispose();
  });
}

function digArrivalFrame(
  shot: LaunchPresentation,
  dug: ReturnType<typeof createCinematicTunnel> | undefined,
) {
  if (!dug || !rescueEnabled(shot) || !shot.arrivalTerrain)
    return (seconds: number) => tunnelPhotoFrame(seconds, tunnelPopSeconds + 0.14);
  const water = shot.arrivalTerrain === "ocean";
  const anchor = {
    point: dug.touchdown.clone().add(new Vector3(0, -0.19, 0)),
    rotationY: landingPhotoRotation(shot.arrivalHeading ?? 0, new Vector3(0, 0, -1)),
    ...(water ? {} : { hole: dug.exit }),
  };
  const start = water ? oceanDigSurfaceSeconds - 0.07 : tunnelPopSeconds;
  return (seconds: number) => digLandingPhotoFrame(seconds, start, anchor, water);
}

function journeyArrivalFrame(
  route: CinematicRoute | undefined,
  shot: LaunchPresentation,
  dug: ReturnType<typeof createCinematicTunnel> | undefined,
) {
  if (!route) return digArrivalFrame(shot, dug);
  if (!shot.arrival && !shot.arrivalTerrain) return () => ({ amount: 0, mayBegin: false });
  const approach = new Vector3();
  route.sample(cinematicContactSeconds, new Vector3(), approach);
  const anchor = landingPhotoAnchor(
    route,
    approach,
    shot.cinematic?.track?.points.at(-1)?.surface?.azimuthDeg ?? 0,
  );
  const contact = flightPhotoContact(route);
  return (seconds: number) => flightPhotoFrame(seconds, contact, anchor);
}

/** Wrapped externally to run the full replay at a slower rate or hold an inspection frame. */
export function advanceReplay(elapsed: number, seconds: number, speed: number): number {
  return elapsed + Math.max(0, Math.min(0.05, seconds)) * Math.max(0, Math.min(2, speed));
}
