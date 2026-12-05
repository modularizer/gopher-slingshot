/** Handoff from the live launcher into an authored film, with a practical cloud or dust wipe. */
import { Vector3, type Object3D, type PerspectiveCamera, type Scene } from "three";
import {
  flightRuntime,
  cinematicContactSeconds,
  fade,
  flightChapter,
  type CinematicAngle,
  type CinematicRoute,
} from "./cinematicFlight";
import { createCinematicReplay, type CinematicHandoff } from "./cinematicReplay";
import { cinematicTunnelSeconds, createCinematicTunnel, tunnelChapter } from "./cinematicTunnel";
import { tunnelPopSeconds } from "./cinematicTunnelPath";
import {
  flightPhotoContact,
  flightPhotoFrame,
  landingPhotoAnchor,
  tunnelPhotoFrame,
  type LandingPhotoFrame,
} from "./landingPhotoFrame";
import { oceanRescueSeconds, scoredOceanRescue } from "./oceanRescue";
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

export function presentationSeconds(cue: LaunchCue, shot: LaunchPresentation): number {
  if (!shot.cinematic) return spliceSeconds(cue, shot);
  const film = filmSeconds(shot.mode, { ...shot, ...shot.cinematic });
  const rescue =
    shot.mode === "flight" && scoredOceanRescue(Boolean(shot.cinematic.track), shot.arrivalTerrain);
  return spliceSeconds(cue, shot) + film + (rescue ? oceanRescueSeconds : 0);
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
  const tunnel = shot.mode === "tunnel";
  const flight = tunnel
    ? undefined
    : createCinematicReplay(
        gopher,
        handoff,
        { ...shot, ...film },
        originalFov,
        launchScene,
        launcherRoot,
      );
  const replay = flight ?? createCinematicTunnel(gopher, handoff);
  const arrivalFrame = journeyArrivalFrame(flight?.route, shot);
  return {
    route: flight?.route,
    update(seconds: number, angle: CinematicAngle): JourneyFrame {
      replay.update(seconds, camera, angle);
      const frame = flight?.route.frame(seconds);
      return {
        scene: replay.scene,
        title:
          flight && frame
            ? scoredOceanRescue(Boolean(flight.route.scored), shot.arrivalTerrain) &&
              seconds >= flightPhotoContact(flight.route) + 0.72
              ? "Ocean rescue"
              : flightChapter(flight.route, frame)
            : tunnelChapter(seconds),
        opacity: tunnel ? journeyVeil(seconds, true) : 0,
        veil: tunnel ? "#554232" : "#e4e5db",
        arrival: arrivalFrame(seconds),
      };
    },
    dispose(): void {
      replay.dispose();
      camera.position.copy(originalPosition);
      camera.quaternion.copy(originalRotation);
      camera.fov = originalFov;
      camera.far = originalFar;
      camera.updateProjectionMatrix();
    },
  };
}

function journeyArrivalFrame(route: CinematicRoute | undefined, shot: LaunchPresentation) {
  if (!route) return (seconds: number) => tunnelPhotoFrame(seconds, tunnelPopSeconds + 0.14);
  if (!shot.arrival) return () => ({ amount: 0, mayBegin: false });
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
