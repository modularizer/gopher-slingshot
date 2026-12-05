/** Readiness comes from local setup and the replicated room state, not a separate player toggle. */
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
  return validOriginId(personal) && player.locationId === sharedLocationId(personal);
}

/** Undefined means the room already agrees or this client is not an active lobby player. */
export function lobbyReadyUpdate(
  state: RoomState | null,
  player: RoomPlayer | undefined,
  personalOrigin: string | undefined,
  setupPending: boolean,
): boolean | undefined {
  if (
    !state ||
    state.phase !== "lobby" ||
    state.handoff ||
    !player ||
    player.spectator ||
    player.watchOnly
  )
    return;
  const ready = !setupPending && preparedOrigin(state, player, personalOrigin);
  return ready === player.ready ? undefined : ready;
}
