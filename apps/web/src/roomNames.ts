/** Room display names: default to the character's own name (Jerry, Frank…) and are always unique per room. */
import { costumes } from "./gopher/costumes";
import { effectiveCostume } from "./roomCostumes";
import type { RoomPlayer } from "./room";

/** The stored name of a player who never chose one; it means "use my character's name". */
export const defaultPlayerName = "Gopher";
const maxNameLength = 40;

export function isDefaultName(name: string): boolean {
  const clean = name.trim();
  return clean === "" || clean === defaultPlayerName;
}

function characterName(player: RoomPlayer, players: readonly RoomPlayer[]): string {
  if (player.spectator) return "Spectator";
  const id = effectiveCostume(player, players);
  return costumes.find((costume) => costume.id === id)?.name ?? defaultPlayerName;
}

function suffixed(base: string, n: number): string {
  const tail = ` ${String(n)}`;
  return base.slice(0, maxNameLength - tail.length) + tail;
}

/** Apply character-derived names, then make every name unique (case-insensitive, first come). */
export function uniqueNames(players: RoomPlayer[], latestId?: string): RoomPlayer[] {
  const taken = new Set<string>();
  // Whoever just changed their name is resolved last, so existing holders keep theirs.
  const order = [...players].sort((a, b) => Number(a.id === latestId) - Number(b.id === latestId));
  const resolved = new Map(order.map((player) => [player.id, resolve(player)]));
  return players.map((player) => resolved.get(player.id) ?? player);
  function resolve(player: RoomPlayer): RoomPlayer {
    const wanted = player.autoName ? characterName(player, players) : player.name;
    let name = wanted;
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = suffixed(wanted, n);
    taken.add(name.toLowerCase());
    return name === player.name ? player : { ...player, name };
  }
}

/** The name currently shown for a player, or "" before they appear in the room. */
export function roomPlayerName(
  state: { players: readonly RoomPlayer[] } | null,
  id: string,
): string {
  return state?.players.find((player) => player.id === id)?.name ?? "";
}

export function shownName(player: RoomPlayer | undefined): string {
  return player?.name ?? "";
}
