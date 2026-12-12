/** Presentation boundary between a room's local roster and a larger match feed. */
import { createContext, useContext } from "react";
import type { PodiumEntrant } from "./gopher/PodiumScene";

export const fullListLimit = 100;
export const rosterPreviewLimit = 12;

export interface PlayerCount {
  value: number;
  exact: boolean;
}
export interface GlobalBoardView {
  /** Exactly the known leaders, never fabricated from the local room's ranks. */
  leaders: readonly PodiumEntrant[];
  personal?: { score: number; rank?: { best: number; worst: number } };
  verified: boolean;
}
export interface MatchAudience {
  roomCode: string;
  count: PlayerCount;
  /** Only include standings for this match ID; the lobby can receive count before a match. */
  matchId?: string;
  live?: GlobalBoardView;
  round?: { index: number; board: GlobalBoardView };
  final?: GlobalBoardView;
}

export const MatchAudienceContext = createContext<MatchAudience | undefined>(undefined);

export function useMatchAudience(code: string): MatchAudience | undefined {
  const audience = useContext(MatchAudienceContext);
  return audience?.roomCode === code ? audience : undefined;
}

export function allowFullList(rows: number, globalFeed = false): boolean {
  return !globalFeed && rows <= fullListLimit;
}

export function countText(count: PlayerCount, compact = false): string {
  const visible = count.value.toLocaleString(
    undefined,
    compact ? { notation: "compact", maximumFractionDigits: 1 } : undefined,
  );
  if (count.exact) return visible;
  return compact ? "≈" + visible : "About " + visible;
}

export function chooseRoster<T extends { id: string }>(
  members: readonly T[],
  localId: string | undefined,
): readonly T[] {
  if (allowFullList(members.length)) return members;
  const local = members.find(({ id }) => id === localId);
  if (!local) return members.slice(0, rosterPreviewLimit);
  const index = members.indexOf(local);
  if (index < rosterPreviewLimit) return members.slice(0, rosterPreviewLimit);
  return [...members.slice(0, rosterPreviewLimit - 1), local];
}

export function matchesAudience(audience: MatchAudience, matchId: string | undefined): boolean {
  return matchId !== undefined && matchId === audience.matchId;
}

export function rankText(rank: { best: number; worst: number }, verified: boolean): string {
  const best = rank.best.toLocaleString();
  if (rank.best === rank.worst) return (verified ? "#" : "≈ #") + best;
  return best + "–" + rank.worst.toLocaleString();
}
