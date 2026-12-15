/** Read the local journal and recompute today's rating without rewriting historical shots. */
import { readShotRows } from "./historyDb";
import { measureShot } from "./measure";
import { readSnapshot } from "./readSnapshot";
import { playerProgress } from "./summarize";
import { loadSavedMatches, type SavedMatch } from "./matchLedger";
import { officialRoundScores } from "./officialRoundScores";

function parse(payload: string): unknown {
  try {
    return JSON.parse(payload);
  } catch {
    return undefined;
  }
}

/** Each input comes from local storage, never from a network peer. */
export async function loadProgress(): Promise<ReturnType<typeof playerProgress>> {
  const [journal, matches] = await Promise.all([readShotRows(), loadSavedMatches()]);
  return calculateProgress(journal, matches);
}

export function calculateProgress(
  journal: ReadonlyMap<string, string>,
  matches: readonly SavedMatch[] = [],
) {
  const scores = officialRoundScores(matches);
  const shots = [...journal.values()].flatMap((value) => {
    const snapshot = readSnapshot(parse(value));
    if (!snapshot) return [];
    const score =
      snapshot.round === undefined || !snapshot.matchKey
        ? undefined
        : scores.get(snapshot.matchKey)?.get(snapshot.round);
    return [measureShot(score === undefined ? snapshot : { ...snapshot, officialScore: score })];
  });
  return playerProgress(shots);
}
