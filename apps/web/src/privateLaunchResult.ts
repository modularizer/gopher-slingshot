/** Split the shooter's exact replay from the public landing record. */
import {
  bearingDegrees,
  surfaceDistanceMeters,
  type GeoPoint,
  type TolerantResult,
} from "@gopher/engine";
import { resolveCoordinateOrigin } from "./launchOrigins";
import type { Place } from "./locations";
import type { RoomState, RoundScore, ShotCommand } from "./room";
import { launchPrivacy, maskedPublicRoom, publicLaunchOrigin } from "./publicLaunchPrivacy";
import { projectPrivateShot, type PublicMiss } from "./privacyShotProjection";
import { tabStorage } from "./tabStorage";

export interface ApproximatePublicShot {
  /** The translated landing shown to peers, never the real scored landing. */
  landing: GeoPoint | null;
  originName: string;
  miss?: PublicMiss;
}

export function shouldMaskShot(state: RoomState, origin: Place): boolean {
  return maskedPublicRoom(state.code) && resolveCoordinateOrigin(origin.id) !== undefined;
}

function shiftedLocation(target: Place, standIn: Place, simulation: TolerantResult) {
  const projected = projectPrivateShot(simulation.adjusted, target.point, standIn.point);
  return {
    location: {
      landing: projected?.landing ?? null,
      originName: resolveCoordinateOrigin(standIn.id) ? "Approximate launch" : standIn.name,
      ...(projected && { miss: projected.miss }),
    },
    heading: projected ? bearingDegrees(standIn.point, projected.landing) : 0,
  };
}

/** Build a new wire record from a whitelist. Never spread the private launch into it. */
export function maskedScore(
  score: RoundScore,
  real: Place,
  target: Place,
  simulation: TolerantResult,
): RoundScore | undefined {
  const privacy = launchPrivacy();
  const standIn = publicLaunchOrigin(real.id, privacy);
  if (!standIn) return undefined; // Fail closed rather than sending exact GPS or heading.
  const { location, heading } = shiftedLocation(target, standIn, simulation);
  const sharedPoints = score.score;
  const mode = simulation.raw.mode;
  return {
    playerId: score.playerId,
    score: sharedPoints,
    rawScore: sharedPoints,
    ...(score.longRouteBonus && { longRouteBonus: score.longRouteBonus }),
    missMeters:
      location.landing === null ? null : surfaceDistanceMeters(location.landing, target.point),
    status: score.status,
    launch: {
      originId: standIn.id,
      launcherId: "toothpick",
      power: 0,
      azimuthDeg: heading,
      elevationDeg: mode === "tunnel" ? -30 : 30,
    },
    publicShot: location,
  };
}

interface LocalReplay {
  key: string;
  launch: ShotCommand;
}
const replayKey = "gopher.current-private-launch-v1";
let replay: LocalReplay | undefined;

function shotKey(state: RoomState, player: string): string {
  return JSON.stringify([state.code, state.matchSerial, state.matchSeed, state.round, player]);
}

export function rememberPrivateLaunch(state: RoomState, score: RoundScore): void {
  replay = { key: shotKey(state, score.playerId), launch: score.launch };
  tabStorage.setItem(replayKey, JSON.stringify(replay));
}

export function exactLocalLaunch(
  state: RoomState,
  playerId: string | undefined,
): ShotCommand | undefined {
  const found = state.results.find(({ playerId: id }) => id === playerId);
  if (!found?.publicShot) return found?.launch;
  const key = shotKey(state, found.playerId);
  if (replay?.key === key) return replay.launch;
  try {
    const raw = JSON.parse(tabStorage.getItem(replayKey) ?? "null") as LocalReplay | null;
    if (raw?.key === key) {
      replay = raw;
      return raw.launch;
    }
  } catch {
    // A player who arrives on a different device still sees the real public landing.
  }
  return undefined;
}
