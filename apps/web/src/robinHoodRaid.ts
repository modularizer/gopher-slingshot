/** A deterministic, zero-sum transfer, independent of the artwork and shot accuracy. */
import type { RoomState } from "./room";
import { isScoreMeshRoom } from "./scoreMeshTopology";

export interface RobinHoodRaid {
  round: number;
  donor: string;
  recipients: readonly string[];
  each: 1 | 2;
}

/** Select a recorded raid only on its round, or on the final local standings. */
export function podiumRaid(state: RoomState, show: boolean, round?: number) {
  const raid = state.robinHoodRaid;
  return show && (round === undefined || raid?.round === round) ? raid : undefined;
}

export function robinHoodDelta(raid: RobinHoodRaid, playerId: string): number {
  if (raid.donor === playerId) return -(raid.recipients.length * raid.each);
  return raid.recipients.includes(playerId) ? raid.each : 0;
}

function eligibleShooters(state: RoomState) {
  const players = state.players.filter((p) => !p.spectator);
  if (players.length < 2 || players.length > 100 || players.some((p) => !p.supportsRobinHood))
    return;
  const scored = new Set(
    state.results.filter((r) => r.status !== "no-shot").map((r) => r.playerId),
  );
  return players.every(({ id }) => scored.has(id)) ? players : undefined;
}

export function raidRunawayLeader(state: RoomState): RoomState {
  if (state.phase !== "reveal" || state.robinHoodRaid || isScoreMeshRoom(state.code)) return state;
  const players = eligibleShooters(state);
  if (!players) return state;
  const [leader, runnerUp, ...others] = players.sort((a, b) => b.total - a.total);
  if (!leader || !runnerUp) return state;
  const recipients = [runnerUp, ...others].map(({ id }) => id);
  const gap = leader.total - runnerUp.total;
  // Use at most 5% of the gap, counting both the debit and the runner-up's credit.
  const relativeFloor = Math.ceil(leader.total * 0.1);
  if (gap < Math.max(100, relativeFloor, 20 * (recipients.length + 1))) return state;
  const each = gap >= Math.max(250, 40 * (recipients.length + 1)) ? 2 : 1;
  const raid: RobinHoodRaid = { round: state.round, donor: leader.id, recipients, each };
  return {
    ...state,
    revision: state.revision + 1,
    robinHoodRaid: raid,
    players: state.players.map((p) => ({ ...p, total: p.total + robinHoodDelta(raid, p.id) })),
  };
}
