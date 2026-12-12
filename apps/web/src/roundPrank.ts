/** Read-only selection shared by aim, replay, and standings. Never writes a room event. */
import type { DailyCourseKey } from "./lobbyCourse";
import type { RoomState } from "./room";
import {
  activeSabotage,
  sabotagePool,
  type SabotageDelivery,
  type SabotageKind,
} from "./roomSabotage";
import { hashSeed } from "./seededRandom";

export type RoundPrank =
  | { source: "sent"; item: SabotageKind; key: string; delivery: SabotageDelivery }
  | { source: "solo"; item: SabotageKind; key: string };

function isOnlyShooter(state: RoomState, target: string): boolean {
  const shooters = state.players.filter((player) => !player.spectator);
  return shooters.length === 1 && shooters[0]?.id === target;
}

function soloIdentity(
  state: RoomState,
  routeDaily: DailyCourseKey | undefined,
): string | undefined {
  const daily = state.dailyCourse ?? routeDaily;
  return daily ? `daily:${daily.date}:${daily.number.toString()}` : state.matchId;
}

function soloItem(state: RoomState, round: number, identity: string): SabotageKind | undefined {
  if (state.phase === "lobby" || state.matchSeed === undefined) return;
  const pick = hashSeed("kitchen-mischief:" + identity + ":" + state.matchSeed.toString());
  // One in four matches, once in that match; a one-round game is eligible just like any other.
  if (pick % 4 || Math.floor(pick / 4) % state.rounds !== round) return;
  const pool = sabotagePool(state);
  return pool[Math.floor(pick / 4 / state.rounds) % pool.length];
}

export function roundPrank(
  state: RoomState,
  target: string | undefined,
  round: number,
  solo: boolean,
  routeDaily?: DailyCourseKey,
): RoundPrank | undefined {
  if (!target) return;
  const sent = activeSabotage(state, target, round);
  if (sent)
    return {
      source: "sent",
      item: sent.item,
      key: sent.match + ":" + round.toString(),
      delivery: sent,
    };
  if (!solo || !isOnlyShooter(state, target)) return;
  const identity = soloIdentity(state, routeDaily);
  if (!identity) return;
  const item = soloItem(state, round, identity);
  return item ? { source: "solo", item, key: identity + ":" + round.toString() } : undefined;
}
