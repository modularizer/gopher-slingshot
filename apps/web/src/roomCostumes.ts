/** Shared roster limit and exclusive-by-default costume rules for multiplayer. */
import { costumes } from "./gopher/costumes";
import type { RoomPlayer } from "./room";

export const roomCapacity = 32;
export const characterSeats = costumes.length;

export function validCostume(id: unknown): id is string {
  return typeof id === "string" && costumes.some((costume) => costume.id === id);
}

export function hasOpenCharacterSeat(players: readonly RoomPlayer[]): boolean {
  return players.filter((player) => !player.spectator).length < characterSeats;
}

/** Give open seats to queued players without displacing players already in the round. */
export function restorePlayerSeats(players: RoomPlayer[]): RoomPlayer[] {
  const active = players.filter((player) => !player.watchOnly && !player.spectator);
  const waiting = players.filter((player) => !player.watchOnly && player.spectator);
  const admitted = new Set([...active, ...waiting].slice(0, characterSeats).map(({ id }) => id));
  return players.map((player) => ({ ...player, spectator: !admitted.has(player.id) }));
}

/** Release any duplicate claims loaded from an older lobby. */
export function releaseDuplicates(players: RoomPlayer[]): RoomPlayer[] {
  const used = new Set<string>();
  return players.map((player) => {
    const { costumeId, ...unclaimed } = player;
    if (!costumeId || player.spectator) return player;
    if (used.has(costumeId)) return unclaimed;
    used.add(costumeId);
    return player;
  });
}

/**
 * What a player will wear: their lock, or the first preference nobody ahead of them takes.
 * It follows the same pass as `fillCostumes`, so two players previewing the same look never both
 * show it; locked costumes outrank previews.
 */
export function effectiveCostume(
  player: RoomPlayer,
  players: readonly RoomPlayer[],
): string | undefined {
  if (player.spectator) return undefined;
  const roster = players.some((member) => member.id === player.id) ? players : [...players, player];
  return fillCostumes([...roster]).find((member) => member.id === player.id)?.costumeId;
}

function preferredAvailable(
  player: RoomPlayer,
  held: ReadonlySet<string | undefined>,
): string | undefined {
  const preference = player.costumePreferences?.find((id) => !held.has(id));
  return preference ?? costumes.find(({ id }) => !held.has(id))?.id;
}

/** Reserve explicit picks first, then serve each remaining player their first open preference. */
export function fillCostumes(players: RoomPlayer[]): RoomPlayer[] {
  const unique = releaseDuplicates(players);
  const used = new Set(unique.filter((p) => !p.spectator).map((p) => p.costumeId));
  return unique.map((player) => {
    if (player.spectator || player.costumeId) return player;
    const costumeId = preferredAvailable(player, used);
    if (!costumeId) return { ...player, spectator: true };
    used.add(costumeId);
    return { ...player, costumeId, tentativeCostume: true };
  });
}
/** Assigned round costumes are not lobby locks in the next game. */
export function releaseMatchAssignments(players: RoomPlayer[]): RoomPlayer[] {
  return players.map((player) => {
    if (!player.tentativeCostume) return player;
    const unlocked = { ...player };
    delete unlocked.costumeId;
    delete unlocked.tentativeCostume;
    return unlocked;
  });
}

/** Names stay attached to their own 3D stops. */
export function roomClaims(players: readonly RoomPlayer[]): ReadonlyMap<string, string> {
  const claims = new Map<string, string[]>();
  for (const player of players) {
    if (player.spectator || !player.costumeId) continue;
    const names = claims.get(player.costumeId) ?? [];
    names.push(player.name);
    claims.set(player.costumeId, names);
  }
  return new Map([...claims].map(([id, names]) => [id, names.join(", ")]));
}

/** Use one allocation for the roster, the occupied seats, and their visible nameplates. */
export function lobbyWardrobeAllocation(players: readonly RoomPlayer[], localId?: string) {
  const wearing = fillCostumes([...players]);
  const occupied = new Set<string>();
  for (const player of wearing) {
    if (!player.spectator && player.id !== localId && player.costumeId)
      occupied.add(player.costumeId);
  }
  return {
    assigned: wearing.find((member) => member.id === localId && !member.spectator)?.costumeId,
    owners: roomClaims(wearing),
    occupied,
  };
}
