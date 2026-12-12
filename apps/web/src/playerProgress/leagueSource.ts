/** Share one recent local league index between lobby, recap, and My Gopher. */
import { completedMatchRevision, loadSavedMatches, type SavedMatch } from "./matchLedger";
import {
  detectLeagues,
  suggestLeagueFromDetected,
  type LeagueSuggestion,
  type LocalLeague,
} from "./leagueHistory";

let cached:
  | {
      revision: number;
      until: number;
      rows: Promise<SavedMatch[]>;
      seen: Map<string, LocalLeague[]>;
    }
  | undefined;

function leagueCache() {
  const revision = completedMatchRevision();
  const now = Date.now();
  if (cached?.revision === revision && now < cached.until) return cached;
  cached = { revision, until: now + 20_000, rows: loadSavedMatches(), seen: new Map() };
  return cached;
}

function indexedLeagues(
  cache: ReturnType<typeof leagueCache>,
  rows: SavedMatch[],
  excluded?: string,
) {
  const key = excluded ?? "";
  const prior = cache.seen.get(key);
  if (prior) return prior;
  const detected = detectLeagues(excluded ? rows.filter((match) => match.key !== excluded) : rows);
  cache.seen.set(key, detected);
  return detected;
}

export async function loadLeagueHistory(): Promise<LocalLeague[]> {
  const cache = leagueCache();
  return indexedLeagues(cache, await cache.rows);
}

export async function loadLeagueSuggestion(
  rosterIds: readonly string[],
  excludedMatchId?: string,
): Promise<LeagueSuggestion | undefined> {
  const cache = leagueCache();
  const rows = await cache.rows;
  return suggestLeagueFromDetected(
    rows,
    rosterIds,
    indexedLeagues(cache, rows, excludedMatchId),
    excludedMatchId,
  );
}
