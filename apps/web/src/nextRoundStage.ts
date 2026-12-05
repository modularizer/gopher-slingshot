/** Prepare the next committed launcher plan without advancing the game or enabling input. */
import { resolveOrigin } from "./launchOrigins";
import { roomShotOrigin } from "./roomOrigins";
import type { RoomState } from "./room";

export function nextRoundStage(state: RoomState, personalOrigin?: string) {
  const round = state.round + 1;
  if (round >= state.rounds) return undefined;
  const target = resolveOrigin(state.targetIds[round] ?? "");
  const origin = resolveOrigin(roomShotOrigin({ ...state, round }, undefined, personalOrigin));
  return origin && target ? { round, origin, target } : undefined;
}

/** Reuse an extra canvas only on noncompact hardware with spare capacity. */
export function canStageNextRound(
  compact: boolean,
  logicalCores: number,
  memoryGiB: number | undefined,
  backgroundAllowed: boolean,
): boolean {
  return !compact && logicalCores >= 4 && (memoryGiB ?? 4) >= 4 && backgroundAllowed;
}
