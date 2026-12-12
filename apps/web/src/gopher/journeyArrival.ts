/** Keep scenery and the optional theater anchored to the scored physical landing. */
import { Vector3, type Scene } from "three";
import { cinematicContactSeconds, type CinematicRoute } from "./cinematicFlight";
import type { createCinematicReplay } from "./cinematicReplay";
import { digRescueContact, type createCinematicTunnel } from "./cinematicTunnel";
import { tunnelPopSeconds } from "./cinematicTunnelPath";
import { oceanDigSurfaceSeconds } from "./oceanDigEmergence";
import type { LaunchPresentation } from "./launchPresentation";
import {
  digLandingPhotoFrame,
  flightPhotoContact,
  flightPhotoFrame,
  landingPhotoAnchor,
  landingPhotoRotation,
  tunnelPhotoFrame,
} from "./landingPhotoFrame";

export function shouldStageRescue(shot: LaunchPresentation): boolean {
  return Boolean(
    shot.rescuePreview || (shot.mode === "tunnel" ? shot.arrival : shot.cinematic?.track),
  );
}

export function routeParadeAnchor(
  hasCut: boolean,
  scene: Scene,
  flight: ReturnType<typeof createCinematicReplay> | undefined,
  dug: ReturnType<typeof createCinematicTunnel> | undefined,
  digDelay: number,
  terrain: LaunchPresentation["arrivalTerrain"],
) {
  if (hasCut) return;
  const ocean = terrain === "ocean";
  if (flight)
    return {
      scene,
      point: flight.route.touchdown,
      at: flightPhotoContact(flight.route) + flight.rescueDelay + 1.47,
      ocean,
    };
  return dug
    ? {
        scene,
        point: dug.touchdown,
        at: digRescueContact(terrain) + digDelay + (ocean ? 1.18 : 0.84),
        ocean,
      }
    : undefined;
}

function digArrivalFrame(
  shot: LaunchPresentation,
  dug: ReturnType<typeof createCinematicTunnel> | undefined,
) {
  if (!dug || !shouldStageRescue(shot) || !shot.arrivalTerrain)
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

export function journeyArrivalFrame(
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
