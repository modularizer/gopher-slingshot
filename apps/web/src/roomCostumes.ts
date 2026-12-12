/** Shared roster limit and exclusive-by-default costume rules for multiplayer. */
import { costumes, standardCostumes } from "./gopher/costumes";
import type { RoomPlayer } from "./room";

export const roomCapacity = 32;
export const exclusiveCostumeThreshold = 10;

export function costumeSharingAtThreshold(players: readonly RoomPlayer[]): boolean {
  const assigned = new Set<string>();
  for (const player of players) {
    if (!player.spectator && player.costumeId) assigned.add(player.costumeId);
  }
  return assigned.size >= exclusiveCostumeThreshold;
}

export function validCostume(id: unknown): id is string {
  return typeof id === "string" && costumes.some((costume) => costume.id === id);
}

export function hasOpenPlayerSeat(players: readonly RoomPlayer[]): boolean {
  return players.filter((player) => !player.spectator).length < roomCapacity;
}

/** Give open seats to queued players without displacing players already in the round. */
export function restorePlayerSeats(players: RoomPlayer[]): RoomPlayer[] {
  const active = players.filter((player) => !player.watchOnly && !player.spectator);
  const waiting = players.filter((player) => !player.watchOnly && player.spectator);
  const admitted = new Set([...active, ...waiting].slice(0, roomCapacity).map(({ id }) => id));
  return players.map((player) => ({ ...player, spectator: !admitted.has(player.id) }));
}

/** Release any duplicate claims loaded from an older lobby. */
export function releaseDuplicates(players: RoomPlayer[], sharing = false): RoomPlayer[] {
  if (sharing || costumeSharingAtThreshold(players)) return players;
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
 * What a player will wear: their lock, or the same preference used by round assignment.
 * Locks outrank previews while sharing is off.
 */
export function effectiveCostume(
  player: RoomPlayer,
  players: readonly RoomPlayer[],
  sharing = false,
): string | undefined {
  if (player.spectator) return undefined;
  const roster = players.some((member) => member.id === player.id) ? players : [...players, player];
  return fillCostumes([...roster], sharing).find((member) => member.id === player.id)?.costumeId;
}

function preferredAvailable(
  player: RoomPlayer,
  held: ReadonlySet<string>,
  sharing: boolean,
): string | undefined {
  const preference = player.costumePreferences?.find((id) => sharing || !held.has(id));
  return (
    preference ?? standardCostumes.find(({ id }) => !held.has(id))?.id ?? standardCostumes[0]?.id
  );
}

/** Reserve explicit picks first, then serve each remaining player their first open preference. */
export function fillCostumes(players: RoomPlayer[], sharing = false): RoomPlayer[] {
  const unique = releaseDuplicates(players, sharing);
  const used = new Set(unique.flatMap((p) => (!p.spectator && p.costumeId ? [p.costumeId] : [])));
  return unique.map((player) => {
    if (player.spectator || player.costumeId) return player;
    const costumeId = preferredAvailable(
      player,
      used,
      sharing || used.size >= exclusiveCostumeThreshold,
    );
    if (!costumeId) return player;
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
export function lobbyWardrobeAllocation(
  players: readonly RoomPlayer[],
  localId?: string,
  sharing = false,
) {
  const unlocked = sharing || costumeSharingAtThreshold(players);
  const wearing = fillCostumes([...players], unlocked);
  const occupied = new Set<string>();
  // Preview choices help spread initial outfits in small rooms, but can't lock out
  // real selections once the lobby has at least ten active players.
  const claims =
    players.filter((p) => !p.spectator).length >= exclusiveCostumeThreshold ? players : wearing;
  for (const player of unlocked ? [] : claims) {
    if (!player.spectator && player.id !== localId && player.costumeId)
      occupied.add(player.costumeId);
  }
  return {
    assigned: wearing.find((member) => member.id === localId && !member.spectator)?.costumeId,
    owners: roomClaims(wearing),
    occupied,
  };
}
