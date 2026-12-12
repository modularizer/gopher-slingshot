/** Readiness comes from local setup and the replicated room state, not a separate player toggle. */
import { maskedPublicRoom } from "./publicLaunchPrivacy";
import { gameOf } from "./games";
import { validOriginId } from "./launchOrigins";
import { usesDeviceOrigin } from "./lobbyDevicePolicy";
import type { RoomPlayer, RoomState } from "./room";
import { sharedLocationId } from "./roomEach";

function preparedOrigin(
  state: RoomState,
  player: RoomPlayer,
  personalOrigin: string | undefined,
): boolean {
  const origins = gameOf(state).origins;
  if (!usesDeviceOrigin(origins)) return validOriginId(state.originId);
  if (origins !== "each") return validOriginId(personalOrigin);
  // A reconnect may already have a shared position in the room log.
  const personal = personalOrigin ?? player.locationId;
  if (maskedPublicRoom(state.code))
    return (
      validOriginId(personal) &&
      validOriginId(player.locationId) &&
      !player.locationId.startsWith("geo:gps:")
    );
  return validOriginId(personal) && player.locationId === sharedLocationId(personal);
}

/** Undefined means the room already agrees or this client is not an active lobby player. */
export function lobbyReadyUpdate(
  state: RoomState | null,
  player: RoomPlayer | undefined,
  personalOrigin: string | undefined,
  setupPending: boolean,
  tutorial = false,
): boolean | undefined {
  if (!state || !player || !canReportReadiness(state, player)) return;
  const ready = !tutorial && !setupPending && preparedOrigin(state, player, personalOrigin);
  return ready === player.ready && tutorial === Boolean(player.tutorial) ? undefined : ready;
}

function canReportReadiness(state: RoomState, player: RoomPlayer): boolean {
  return state.phase === "lobby" && !state.handoff && !player.spectator && !player.watchOnly;
}
