/** Local recurring groups inferred from completed match rosters, not room names. */
import { gameOf } from "../games";
import { historyGameName, recordedMatchParticipants, type SavedMatch } from "./matchLedger";

export interface LeagueMatchPlayer {
  id: string;
  name: string;
  costumeId?: string | undefined;
  score: number;
}

export interface LeagueMatch {
  key: string;
  at: number;
  course: string;
  courseId?: string | undefined;
  localId: string;
  players: LeagueMatchPlayer[];
}

export interface LeagueStanding {
  id: string;
  name: string;
  costumeId?: string | undefined;
  games: number;
  /** Mean finishing percentile (0–100), with ties sharing the midpoint. */
  rating: number;
  provisional: boolean;
}

export interface LocalLeague {
  id: string;
  coreIds: string[];
  matches: LeagueMatch[];
  standings: LeagueStanding[];
}

/** Group nights, not rematches in one sitting. Ignore large-room samples, which lack full rosters. */
export const leagueRules = {
  minimumMatches: 3,
  minimumSpanMs: 12 * 60 * 60 * 1000,
  minimumCore: 3,
  maximumRoster: 32,
  minimumRankedGames: 3,
} as const;

interface Roster {
  ids: string[];
  matches: LeagueMatch[];
}

interface Candidate {
  core: string[];
  rosters: Map<Roster, number>;
}

function finalRoster(saved: SavedMatch): LeagueMatch | undefined {
  if (saved.state.phase !== "complete") return;
  const ids = recordedMatchParticipants(saved.localId, saved.shots, saved.participantIds);
  if (
    ids.size < leagueRules.minimumCore ||
    ids.size > leagueRules.maximumRoster ||
    !ids.has(saved.localId)
  )
    return;
  const players = saved.state.players
    .filter(({ id, total }) => ids.has(id) && Number.isFinite(total) && total >= 0)
    .map(({ id, name, costumeId, total }) => ({ id, name, costumeId, score: total }));
  if (players.length !== ids.size || new Set(players.map(({ id }) => id)).size !== ids.size) return;
  return {
    key: saved.key,
    at: saved.at,
    course: historyGameName(saved.state),
    courseId: saved.state.dailyCourse ? "daily" : gameOf(saved.state).targets,
    localId: saved.localId,
    players,
  };
}

function gatherRosters(saved: Iterable<SavedMatch>): Roster[] {
  const rosters = new Map<string, Roster>();
  const seen = new Set<string>();
  for (const value of saved) {
    if (seen.has(value.key)) continue;
    const match = finalRoster(value);
    if (!match) continue;
    seen.add(match.key);
    const ids = match.players.map(({ id }) => id).sort();
    const key = JSON.stringify(ids);
    const roster = rosters.get(key) ?? { ids, matches: [] };
    roster.matches.push(match);
    rosters.set(key, roster);
  }
  return [...rosters.values()];
}

function indexRosters(rosters: Roster[]): Map<string, Roster[]> {
  const index = new Map<string, Roster[]>();
  for (const roster of rosters) {
    for (const id of roster.ids) {
      const entries = index.get(id) ?? [];
      entries.push(roster);
      index.set(id, entries);
    }
  }
  return index;
}

function commonCounts(index: Map<string, Roster[]>, ids: string[]): Map<Roster, number> {
  const query = new Set(ids);
  const candidateRosters = new Set<Roster>();
  // At least three shared IDs must hit one of these keys. Prefer rarer IDs so
  // the local player common to every record doesn't make all rosters neighbors.
  const keys = [...ids].sort((a, b) => (index.get(a)?.length ?? 0) - (index.get(b)?.length ?? 0));
  for (const id of keys.slice(0, ids.length - leagueRules.minimumCore + 1))
    for (const roster of index.get(id) ?? []) candidateRosters.add(roster);
  const counts = new Map<Roster, number>();
  for (const roster of candidateRosters) {
    const common = roster.ids.reduce((n, id) => n + Number(query.has(id)), 0);
    if (common >= leagueRules.minimumCore) counts.set(roster, common);
  }
  return counts;
}

function supported(matches: LeagueMatch[]): boolean {
  if (matches.length < leagueRules.minimumMatches) return false;
  let earliest = Number.POSITIVE_INFINITY;
  let latest = 0;
  for (const { at } of matches) {
    earliest = Math.min(at, earliest);
    latest = Math.max(at, latest);
  }
  return latest - earliest >= leagueRules.minimumSpanMs;
}

function stableCore(neighbors: Map<Roster, number>, anchor: Roster): string[] {
  const counts = new Map<string, number>();
  let sessions = 0;
  for (const [roster, common] of neighbors) {
    if (
      common < leagueRules.minimumCore ||
      common * 5 < 3 * Math.max(roster.ids.length, anchor.ids.length)
    )
      continue;
    sessions += roster.matches.length;
    for (const id of roster.ids) counts.set(id, (counts.get(id) ?? 0) + roster.matches.length);
  }
  // Start with a real roster, keeping people there for at least two out of three matching games.
  // Never grow a group by recursively adding friends of friends.
  return anchor.ids.filter((id) => (counts.get(id) ?? 0) * 3 >= sessions * 2);
}

function coreSupport(index: Map<string, Roster[]>, core: string[]): Map<Roster, number> {
  const result = new Map<Roster, number>();
  for (const [roster, common] of commonCounts(index, core)) {
    // Require ≥75% of the regulars and ≥60% of the match's actual shooters.
    if (
      common >= leagueRules.minimumCore &&
      common * 4 >= core.length * 3 &&
      common * 5 >= roster.ids.length * 3
    )
      result.set(roster, (2 * common) / (core.length + roster.ids.length));
  }
  return result;
}

function candidatesFor(rosters: Roster[]): Candidate[] {
  const index = indexRosters(rosters);
  const candidates = new Map<string, Candidate>();
  for (const roster of rosters) {
    const core = stableCore(commonCounts(index, roster.ids), roster);
    if (core.length < leagueRules.minimumCore) continue;
    const key = JSON.stringify(core);
    if (candidates.has(key)) continue;
    const support = coreSupport(index, core);
    if (supported([...support.keys()].flatMap(({ matches }) => matches)))
      candidates.set(key, { core, rosters: support });
  }
  return [...candidates.values()];
}

function compareId(a: string, b: string): number {
  return a === b ? 0 : a < b ? -1 : 1;
}

function membership(matches: LeagueMatch[]): string {
  return JSON.stringify(matches.map(({ key }) => key).sort());
}

function rankCore(a: Candidate, b: Candidate): number {
  return b.core.length - a.core.length || compareId(JSON.stringify(a.core), JSON.stringify(b.core));
}

function removeIdentical(candidates: Candidate[]): Candidate[] {
  const byMembership = new Map<string, Candidate>();
  for (const candidate of candidates) {
    const key = membership([...candidate.rosters.keys()].flatMap(({ matches }) => matches));
    const prior = byMembership.get(key);
    if (!prior || rankCore(candidate, prior) < 0) byMembership.set(key, candidate);
  }
  return [...byMembership.values()];
}

function assignRosters(candidates: Candidate[]): Map<Candidate, LeagueMatch[]> {
  const claims = new Map<Roster, { candidate: Candidate; fit: number; tied: boolean }>();
  for (const candidate of candidates) {
    for (const [roster, fit] of candidate.rosters) {
      const prior = claims.get(roster);
      if (!prior || fit > prior.fit) claims.set(roster, { candidate, fit, tied: false });
      else if (fit === prior.fit) prior.tied = true;
    }
  }
  const result = new Map<Candidate, LeagueMatch[]>();
  for (const [roster, { candidate, tied }] of claims) {
    // A bridge match equally compatible with two cores is not assigned to either.
    if (!tied) result.set(candidate, [...(result.get(candidate) ?? []), ...roster.matches]);
  }
  return result;
}

export function leagueStandings(matches: readonly LeagueMatch[]): LeagueStanding[] {
  const totals = new Map<
    string,
    { name: string; costumeId?: string | undefined; at: number; games: number; percentile: number }
  >();
  for (const { at, players } of matches) {
    for (const player of players) {
      const prior = totals.get(player.id) ?? { name: player.name, at, games: 0, percentile: 0 };
      if (at >= prior.at) {
        prior.name = player.name;
        prior.costumeId = player.costumeId;
        prior.at = at;
      }
      const defeats = players.filter(({ score }) => score < player.score).length;
      const ties = players.filter(({ score }) => score === player.score).length - 1;
      prior.percentile += (100 * (defeats + ties / 2)) / Math.max(1, players.length - 1);
      prior.games++;
      totals.set(player.id, prior);
    }
  }
  return [...totals]
    .map(([id, { name, costumeId, games, percentile }]) => ({
      id,
      name,
      costumeId,
      games,
      rating: percentile / games,
      provisional: games < leagueRules.minimumRankedGames,
    }))
    .sort(
      (a, b) =>
        Number(a.provisional) - Number(b.provisional) ||
        b.rating - a.rating ||
        compareId(a.id, b.id),
    );
}

export function detectLeagues(saved: Iterable<SavedMatch>): LocalLeague[] {
  const groups = assignRosters(removeIdentical(candidatesFor(gatherRosters(saved))));
  return [...groups]
    .flatMap(([{ core }, unsorted]) => {
      if (!supported(unsorted)) return [];
      const matches = unsorted.sort((a, b) => b.at - a.at || compareId(a.key, b.key));
      return [
        {
          id: JSON.stringify(core),
          coreIds: core,
          matches,
          standings: leagueStandings(matches),
        },
      ];
    })
    .sort((a, b) => (b.matches[0]?.at ?? 0) - (a.matches[0]?.at ?? 0) || compareId(a.id, b.id));
}

interface RosterCoverage {
  shared: number;
  currentSize: number;
  pastSize: number;
}

export type LeagueSuggestion = RosterCoverage &
  ({ kind: "league"; league: LocalLeague } | { kind: "match"; match: LeagueMatch });

function rosterCoverage(current: Set<string>, past: string[]): RosterCoverage | undefined {
  const shared = past.filter((id) => current.has(id)).length;
  if (shared < leagueRules.minimumCore || shared * 4 < 3 * Math.max(current.size, past.length))
    return;
  return { shared, currentSize: current.size, pastSize: past.length };
}

function coverageFit({ shared, currentSize, pastSize }: RosterCoverage): number {
  return (2 * shared) / (currentSize + pastSize);
}

function establishedSuggestions(leagues: LocalLeague[], current: Set<string>) {
  return leagues
    .flatMap((league) => {
      const coverage = rosterCoverage(current, league.coreIds);
      return coverage ? [{ kind: "league" as const, league, ...coverage }] : [];
    })
    .sort((a, b) => coverageFit(b) - coverageFit(a));
}

function addCompletedMatch(league: LocalLeague, archived?: SavedMatch): LocalLeague {
  const match = archived && finalRoster(archived);
  if (!match || league.matches.some(({ key }) => key === match.key)) return league;
  const core = new Set(league.coreIds);
  const shared = match.players.filter(({ id }) => core.has(id)).length;
  if (
    shared < leagueRules.minimumCore ||
    shared * 4 < 3 * core.size ||
    shared * 5 < 3 * match.players.length
  )
    return league;
  const matches = [...league.matches, match].sort((a, b) => b.at - a.at || compareId(a.key, b.key));
  return { ...league, matches, standings: leagueStandings(matches) };
}

/** The just-completed game can join an independently supported group, never be its own match. */
export function suggestLeagueForRoster(
  saved: Iterable<SavedMatch>,
  rosterIds: readonly string[],
  excludedMatchId?: string,
): LeagueSuggestion | undefined {
  const rows = [...saved];
  const previous = rows.filter(({ key }) => key !== excludedMatchId);
  return suggestLeagueFromDetected(rows, rosterIds, detectLeagues(previous), excludedMatchId);
}

export function suggestLeagueFromDetected(
  all: SavedMatch[],
  rosterIds: readonly string[],
  leagues: LocalLeague[],
  excludedMatchId?: string,
): LeagueSuggestion | undefined {
  const current = new Set(rosterIds);
  if (current.size < leagueRules.minimumCore || current.size > leagueRules.maximumRoster) return;
  const [best, second] = establishedSuggestions(leagues, current);
  if (best) {
    if (second && coverageFit(best) === coverageFit(second)) return;
    const league = addCompletedMatch(
      best.league,
      all.find(({ key }) => key === excludedMatchId),
    );
    return { ...best, league };
  }
  return suggestPastMatch(
    all.filter(({ key }) => key !== excludedMatchId),
    current,
  );
}

function suggestPastMatch(
  previous: SavedMatch[],
  current: Set<string>,
): LeagueSuggestion | undefined {
  const matches = gatherRosters(previous)
    .flatMap(({ ids, matches }) => {
      const coverage = rosterCoverage(current, ids);
      if (!coverage) return [];
      return matches.map((match) => ({ kind: "match" as const, match, ...coverage }));
    })
    .sort((a, b) => coverageFit(b) - coverageFit(a) || b.match.at - a.match.at);
  return matches[0];
}
