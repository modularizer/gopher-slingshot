/**
 * Everyone's-locations games: every player shares where they are, and the match has one round per
 * shared location. In each round all players shoot from that one player's place at the single
 * destination, so everyone but its owner shoots from inside a panorama.
 */
import {
  coordinateOrigin,
  resolveCoordinateOrigin,
  resolveOrigin,
  sharesOrigin,
} from "./launchOrigins";
import { eachDestination, places } from "./locations";
import type { RoomState } from "./room";

/** Most rounds a match has, however many players share a location. */
export const maxEachRounds = 10;
/** Shared positions are rounded to about 110 m: a place to see from, not a street address. */
const sharedDecimals = 3;

/**
 * The origin id a player shares for their own position: coordinates rounded coarsely, height
 * dropped. Preset places are already public and pass through unchanged.
 */
export function sharedLocationId(originId: string): string | undefined {
  const place = resolveCoordinateOrigin(originId);
  if (!place) return resolveOrigin(originId) ? originId : undefined;
  const round = (value: number): number => Number(value.toFixed(sharedDecimals));
  const source = originId.startsWith("geo:gps:") ? "gps" : "virtual";
  return coordinateOrigin(source, {
    latitudeDeg: round(place.point.latitudeDeg),
    longitudeDeg: round(place.point.longitudeDeg),
    heightMeters: 0,
  })?.id;
}

/** Whether the origin a player shoots from is their own position (or its shared rounding). */
export function ownsLocation(originId: string | undefined, personal: string | undefined): boolean {
  if (!originId || !personal) return false;
  return originId === personal || originId === sharedLocationId(personal);
}

/** Players who have shared a position, in join order. */
export function sharedLocations(state: RoomState): { playerId: string; originId: string }[] {
  return state.players.flatMap((player) =>
    !player.spectator && player.locationId
      ? [{ playerId: player.id, originId: player.locationId }]
      : [],
  );
}

/**
 * One round per shared location that is not on top of the destination, all aimed at it. Undefined
 * when nobody has shared a usable location yet.
 */
export function eachPlan(
  state: RoomState,
): { targetIds: string[]; originIds: string[] } | undefined {
  const destination = places.find(({ id }) => id === eachDestination(state.modeId));
  if (!destination) return undefined;
  const originIds = sharedLocations(state)
    .map(({ originId }) => originId)
    .filter((originId) => !sharesOrigin(originId, destination))
    .slice(0, maxEachRounds);
  if (originIds.length === 0) return undefined;
  return { targetIds: originIds.map(() => destination.id), originIds };
}
