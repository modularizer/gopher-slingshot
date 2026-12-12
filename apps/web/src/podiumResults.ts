/** Result podiums use the same published totals as the live standings. */
import { publicRoom, type RoomPlayer, type RoomState } from "./room";
import { robinHoodDelta } from "./robinHoodRaid";
import { roomPlayerColors } from "./roomMatchColors";
import type { PodiumEntrant } from "./gopher/PodiumScene";

function sortedPlayers(state: RoomState, players: readonly RoomPlayer[]): PodiumEntrant[] {
  const colors = roomPlayerColors(state);
  const ranked = players.filter((player) => !player.spectator).sort((a, b) => b.total - a.total);
  let place = 0;
  return ranked.map((player, index) => {
    if (ranked[index - 1]?.total !== player.total) place = index + 1;
    return {
      id: player.id,
      name: player.name,
      costumeId: player.costumeId,
      place,
      score: player.total,
      color: colors.get(player.id),
    };
  });
}

export function roomPodium(state: RoomState): {
  before: PodiumEntrant[];
  after: PodiumEntrant[];
} {
  const visible = publicRoom(state);
  const scores = new Map(visible.results.map(({ playerId, score }) => [playerId, score]));
  const before = sortedPlayers(
    visible,
    visible.players.map((player) => ({
      ...player,
      total:
        player.total -
        (scores.get(player.id) ?? 0) -
        (visible.robinHoodRaid?.round === visible.round
          ? robinHoodDelta(visible.robinHoodRaid, player.id)
          : 0),
    })),
  );
  return { before, after: sortedPlayers(visible, visible.players) };
}

export function podiumOrder(entries: readonly PodiumEntrant[]): string {
  return JSON.stringify(entries.slice(0, 3).map(({ id, place }) => [id, place]));
}

/** A player below the podium gets a clear result directly after the leaders. */
export function podiumAndViewer<T extends { id: string }>(
  players: readonly T[],
  localId?: string,
): T[] {
  const first = players.slice(0, 3);
  const local = players.find(({ id }) => localId === id);
  if (local && !first.includes(local)) first.push(local);
  return first;
}
