/** Match-scoped player colors; reveal order and standings never allocate a color. */
import type { RoomState } from "./room";

const palette = [
  "#75e6ff",
  "#ffc75c",
  "#e297ff",
  "#a9ed83",
  "#ff97a8",
  "#93b2ff",
  "#ff9e70",
  "#60e3bf",
  "#f7eb85",
  "#fa91d1",
  "#b3caff",
  "#cec18a",
  "#f89e86",
  "#bdebdd",
  "#e3a9c5",
  "#d0bbff",
  "#80bba8",
  "#fdad42",
  "#cdeca4",
  "#b692eb",
  "#d8a3ff",
  "#efb9a0",
  "#99c9e8",
  "#eee5b5",
  "#aba5ec",
  "#ed9cb8",
  "#72d5e2",
  "#dbbf7e",
  "#ccb8d1",
  "#9be2a7",
  "#e6ad84",
  "#a7c1ed",
] as const;

type MatchRoster = Pick<RoomState, "players" | "results" | "matchColorOrder">;

/** Append only: spectators take a slot once actively playing, and never lose a former slot. */
export function matchColorOrder(state: MatchRoster): string[] {
  const assigned = state.matchColorOrder ?? [];
  const players = new Set([
    ...state.players.filter((player) => !player.spectator).map(({ id }) => id),
    ...state.results.map(({ playerId }) => playerId),
  ]);
  return [
    ...assigned,
    ...Array.from(players)
      .filter((id) => !assigned.includes(id))
      .sort(),
  ];
}

export function roomPlayerColors(state: MatchRoster): ReadonlyMap<string, string> {
  return new Map(matchColorOrder(state).map((id, index) => [id, palette[index] ?? "#d7e2c8"]));
}
