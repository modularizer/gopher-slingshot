/** Non-rendering room helpers kept separate from the multiplayer screen. */
import { lazy } from "react";
import type { RoomState } from "./room";
import type { RoomView } from "./roomView";
import type { Game } from "./games";
import type { RoomRuleDraft } from "./roomRuleQuery";
import type { MatchLaunch } from "./matchLaunch";
import { admitsGuest } from "./publicLobby";
export const FinishedRoomReview = lazy(async () => ({
  default: (await import("./MatchResults")).FinishedRoomReview,
}));
export function roomIsFull(state: RoomState | null, view: RoomView | null): boolean {
  return state !== null && !view?.me && !admitsGuest(state, false);
}
export function usesLegacySeed(seed: number | undefined, game: Game | undefined): boolean {
  return seed !== undefined && !game;
}
export interface MultiplayerProps {
  code: string;
  home: string;
  game?: Game | undefined;
  rules?: RoomRuleDraft | undefined;
  launch?: MatchLaunch | undefined;
  watchOnly: boolean;
  seed?: number | undefined;
  solo?: boolean | undefined;
  fresh: boolean;
}
