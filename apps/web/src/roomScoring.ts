/** Validate and score one submitted shot for a casual room round. */
import { normalizeRoomLaunch, roomShotOrigin } from "./roomOrigins";
import { resolveShot, shotOutcome } from "./shotScoring";
import { maskedScore, rememberPrivateLaunch, shouldMaskShot } from "./privateLaunchResult";
import { recordLocalShot } from "./localShotHistory";
import {
  submitScored,
  validSubmission,
  type RoomState,
  type RoundScore,
  type ShotCommand,
} from "./room";
import type { RoomConnection } from "./roomConnection";
import { expireRoomTurn } from "./roomTurn";

function evaluateSubmission(state: RoomState, id: string, input: ShotCommand) {
  const player = state.players.find((p) => p.id === id);
  if (!player || player.spectator) return null;
  const launch = normalizeRoomLaunch(state, input);
  const resolved = resolveShot(
    roomShotOrigin(state, launch),
    state.targetIds[state.round] ?? "",
    launch,
    state.toleranceDegrees,
    state.scoringRule,
  );
  if (!resolved) return null;
  const scored: RoundScore = { playerId: id, ...shotOutcome(resolved.simulation), launch };
  return { scored, ...resolved };
}

export function scoreSubmission(
  state: RoomState,
  id: string,
  launch: ShotCommand,
): RoundScore | null {
  return evaluateSubmission(state, id, launch)?.scored ?? null;
}

/** Score and apply a raw command with the shared deterministic engine. */
export function submitRoom(
  state: RoomState,
  id: string,
  launch: ShotCommand,
  round: number,
  now = Date.now(),
): RoomState {
  const active = expireRoomTurn(state, now);
  if (active !== state) return active;
  if (!validSubmission(state, id, launch, round)) return state;
  const scored = scoreSubmission(state, id, launch);
  return scored ? submitScored(state, scored, round, now) : state;
}

/** This player's device scores the shot and peers accept the result. */
export function sendScoredShot(
  connection: Pick<RoomConnection, "submitLocalShot"> | null,
  state: RoomState,
  id: string,
  launch: ShotCommand,
): boolean {
  if (!connection || !validSubmission(state, id, launch, state.round)) return false;
  const resolved = evaluateSubmission(state, id, launch);
  if (!resolved) return false;
  const protectedLaunch = shouldMaskShot(state, resolved.origin);
  const forRoom = protectedLaunch
    ? maskedScore(resolved.scored, resolved.origin, resolved.target, resolved.simulation)
    : resolved.scored;
  if (!forRoom) return false;
  if (protectedLaunch) rememberPrivateLaunch(state, resolved.scored);
  const at = connection.submitLocalShot(forRoom, state);
  if (at === undefined) return false;
  recordLocalShot(state, resolved, at);
  return true;
}
