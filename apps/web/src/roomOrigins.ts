/** Apply room origin policy to scoring, public snapshots, and deterministic replay. */
import { shotOriginId } from "./launchOrigins";
import type { RoomState, ShotCommand } from "./room";

/** The shared launch origin for the room's current round. */
export function roundOrigin(state: RoomState): string {
  return state.roundOriginIds?.[state.round] ?? state.originId;
}

export function roomShotOrigin(state: RoomState, shot?: ShotCommand, draft?: string): string {
  return shotOriginId(
    roundOrigin(state),
    shot ? shot.originId : draft,
    state.allowPlayerOrigins === true,
  );
}

export function normalizeRoomLaunch(state: RoomState, launch: ShotCommand): ShotCommand {
  const booked = {
    ...launch,
    power: launch.elevationDeg < 0 ? 1 : launch.power,
  };
  if (state.allowPlayerOrigins && launch.originId === roomShotOrigin(state, launch)) return booked;
  delete booked.originId;
  return booked;
}
