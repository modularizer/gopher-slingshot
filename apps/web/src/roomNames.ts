/** Character names stay exact; unrelated duplicate nicknames can be disambiguated. */
import { costumes } from "./gopher/costumes";
import { fillCostumes } from "./roomCostumes";
import type { RoomPlayer } from "./room";

/** The stored name of a player who never chose one; it means "use my character's name". */
export const defaultPlayerName = "Gopher";
const maxNameLength = 40;
const characterNames = new Set(costumes.map(({ name }) => name.toLowerCase()));

export function isDefaultName(name: string): boolean {
  const clean = name.trim();
  return clean === "" || clean === defaultPlayerName;
}

function wantedName(
  player: RoomPlayer,
  allocated: ReadonlyMap<string, string | undefined>,
): string {
  if (!player.autoName) return player.requestedName ?? player.name;
  if (player.spectator) return "Spectator";
  const id = allocated.get(player.id);
  return costumes.find((costume) => costume.id === id)?.name ?? defaultPlayerName;
}

function suffixed(base: string, n: number): string {
  const tail = ` ${String(n)}`;
  return base.slice(0, maxNameLength - tail.length) + tail;
}

/** Keep current name holders first, and remove a suffix as soon as the base name frees up. */
export function uniqueNames(
  players: RoomPlayer[],
  latestId?: string,
  sharing = false,
  allowSharedNames = false,
): RoomPlayer[] {
  const taken = new Set<string>();
  const allocated = new Map(
    fillCostumes(players, sharing).map(({ id, costumeId }) => [id, costumeId]),
  );
  const order = players.map((player) => ({ player, wanted: wantedName(player, allocated) }));
  order.sort((a, b) => priority(a) - priority(b));
  const resolved = new Map(order.map(({ player, wanted }) => [player.id, resolve(player, wanted)]));
  return players.map((player) => resolved.get(player.id) ?? player);

  function priority({ player, wanted }: (typeof order)[number]): number {
    if (allowSharedNames && !player.autoName) return -1;
    if (player.id === latestId) return 2;
    return Number(player.name !== wanted);
  }

  function chooseDisplay(player: RoomPlayer, wanted: string): string {
    const lower = wanted.toLowerCase();
    if (allowSharedNames && !player.autoName) {
      taken.add(lower);
      return wanted;
    }
    if (!sharing && !allowSharedNames && characterNames.has(lower)) return wanted;
    let name = wanted;
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = suffixed(wanted, n);
    taken.add(name.toLowerCase());
    return name;
  }
  function resolve(player: RoomPlayer, wanted: string): RoomPlayer {
    const name = chooseDisplay(player, wanted);
    const requestedName = !player.autoName && name !== wanted ? wanted : undefined;
    if (name === player.name && requestedName === player.requestedName) return player;
    const next = { ...player, name };
    if (requestedName === undefined) delete next.requestedName;
    else next.requestedName = requestedName;
    return next;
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
