/** Two private, device-local facts that are not inferable from a single shot. */
import type { ArchivedShot } from "../matchHistory";
import type { RoomState } from "../room";

type Milestone = "multiplayer" | "voice";
const prefix = "gopher-played-v1:";

export function playedMilestone(key: Milestone): boolean {
  try {
    return globalThis.localStorage.getItem(prefix + key) === "yes";
  } catch {
    return false;
  }
}

export function markPlayedMilestone(key: Milestone): void {
  try {
    if (!playedMilestone(key)) globalThis.localStorage.setItem(prefix + key, "yes");
  } catch {
    // Achievement storage never interrupts the game or voice chat.
  }
}

/** A completed match needs another shooter, not just a connected spectator. */
export function hasFinishedMultiplayer(
  phase: RoomState["phase"],
  shots: readonly ArchivedShot[],
  localId: string,
  solo: boolean,
): boolean {
  if (solo || phase !== "complete") return false;
  const participants = new Set(
    shots.filter(({ launch }) => launch !== undefined).map(({ playerId }) => playerId ?? localId),
  );
  return participants.has(localId) && participants.size >= 2;
}
