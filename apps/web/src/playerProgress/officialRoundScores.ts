/** Read gameplay points from accepted local match records, never from a new physics run. */
import type { SavedMatch } from "./matchLedger";

export function officialRoundScores(matches: readonly SavedMatch[]) {
  const indexed = new Map<string, Map<number, number>>();
  for (const { key, state, localId, shots } of matches) {
    const rounds = new Map<number, number>();
    for (const shot of shots) {
      if ((shot.playerId ?? localId) !== localId || !shot.launch) continue;
      if (Number.isSafeInteger(shot.score) && shot.score >= 0) rounds.set(shot.round, shot.score);
    }
    indexed.set(key, rounds);
    if (!state.matchId && typeof state.matchSerial === "number")
      indexed.set(state.code + "#" + String(state.matchSerial), rounds);
  }
  return indexed;
}
