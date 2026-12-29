/** Public stranger lobbies: PUBLIC-<min>-<max> rooms fill, then hand everyone to a private match room. */
import { gamePath, withDefaults, type Game } from "./games";
import { eachDestination } from "./locations";
import type { RoomState } from "./room";
import { eachPlan } from "./roomEach";
import { roomCapacity } from "./roomCostumes";

/** Inclusive player counts a public lobby needs before and until it launches. */
export interface PublicRules {
  min: number;
  max: number;
}
const pattern = /^PUBLIC-([1-9]\d?)-([1-9]\d?)(?:-[0-9A-F]{8})?$/;
/** Lobbies offered on the public directory page. */
export const publicRoomPresets: readonly PublicRules[] = [
  { min: 2, max: 2 },
  { min: 2, max: 4 },
  { min: 2, max: 6 },
  { min: 2, max: 10 },
  { min: 4, max: 10 },
];

/** Read the player limits encoded in a public room code, or null for ordinary rooms. */
export function parsePublicRoom(code: string): PublicRules | null {
  const match = pattern.exec(code);
  const min = Number(match?.[1]);
  const max = Number(match?.[2]);
  if (min < 1 || max < 2 || min > max || max > roomCapacity) return null;
  return match ? { min, max } : null;
}
/** Canonical code for a public lobby. */
export function publicRoomCode({ min, max }: PublicRules): string {
  return `PUBLIC-${min.toString()}-${max.toString()}`;
}
/** FNV-1a, 32 bits, as eight hex digits: a short stable name for a game. */
function hashText(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0;
  }
  return hash.toString(16).toUpperCase().padStart(8, "0");
}
const hashedCode = /^(PUBLIC-[1-9]\d?-[1-9]\d?)-[0-9A-F]{8}$/;
/**
 * The room a public lobby really is. The game is part of a public room's identity, so the same
 * `PUBLIC-2-4` with different games are different rooms; an ordinary room's game is not.
 */
export function publicRoomId(code: string, game: Game): string {
  const base = hashedCode.exec(code)?.[1] ?? code;
  return parsePublicRoom(base) ? `${base}-${hashText(gamePath(withDefaults(game)))}` : code;
}
/** The public code as people write it, without the game's hash. */
export function plainRoomCode(code: string): string {
  return hashedCode.exec(code)?.[1] ?? code;
}
/** Players who will take part in a match; spectators do not count. */
export function lobbyPlayers(state: RoomState): number {
  return state.players.filter((player) => !player.spectator).length;
}
/** Whether a new guest may enter. Public lobbies are players-only and close at their maximum. */
export function admitsGuest(state: RoomState, spectator: boolean): boolean {
  const rules = parsePublicRoom(state.code);
  if (!rules) return state.players.length < roomCapacity;
  return (
    state.phase === "lobby" && !state.handoff && !spectator && state.players.length < rules.max
  );
}
/** Whether a start is allowed now: public lobbies need their minimum. */
export function canStartLobby(state: RoomState): boolean {
  const rules = parsePublicRoom(state.code);
  if (!rules)
    return (
      lobbyPlayers(state) > 0 && (!eachDestination(state.modeId) || eachPlan(state) !== undefined)
    );
  return state.phase === "lobby" && !state.handoff && lobbyPlayers(state) >= rules.min;
}
/** Public lobbies launch by themselves the moment they are full. */
export function shouldAutoLaunch(state: RoomState): boolean {
  const rules = parsePublicRoom(state.code);
  return (
    rules !== null &&
    canStartLobby(state) &&
    lobbyPlayers(state) >= rules.max &&
    !state.players.some((player) => !player.spectator && player.tutorial)
  );
}
/** Tell every player to move to `code`, freeing the public room id for the next group. */
export function handOffLobby(state: RoomState, code: string): RoomState {
  if (!parsePublicRoom(state.code) || !canStartLobby(state)) return state;
  const players = state.players.filter((p) => !p.spectator).map((p) => p.id);
  return { ...state, revision: state.revision + 1, handoff: { code, players } };
}

/** A queued player can start a rematch; an explicit spectator cannot. */
export function canStartRematch(state: RoomState | null, localId: string): boolean {
  return (
    state !== null &&
    state.phase === "complete" &&
    !parsePublicRoom(state.code) &&
    state.players.some(({ id, watchOnly }) => id === localId && !watchOnly)
  );
}

/** After a private match, any current or queued player may start the next one. */
export function playAgainFor(
  state: RoomState | null,
  localId: string,
  startNext: () => void,
): (() => void) | undefined {
  return canStartRematch(state, localId) ? startNext : undefined;
}
