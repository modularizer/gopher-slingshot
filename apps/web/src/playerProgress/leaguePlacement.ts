/** A single source of places for the league podium and the full leaderboard. */
import type { PodiumEntrant } from "../gopher/podiumChoreography";
import type { LeagueStanding } from "./leagueHistory";

export function placeLeaguePlayers(standings: readonly LeagueStanding[]): {
  players: (LeagueStanding & { place?: number })[];
  leaders: PodiumEntrant[];
} {
  let lastRating: number | undefined;
  let lastPlace = 0;
  let ranked = 0;
  const leaders: PodiumEntrant[] = [];
  const players = standings.map((player) => {
    if (player.provisional) return player;
    ranked++;
    // Averaging the same finishing percentiles in a different order can differ
    // by a few floating-point bits; that should not split a tie.
    if (lastRating === undefined || Math.abs(player.rating - lastRating) > 1e-9) {
      lastRating = player.rating;
      lastPlace = ranked;
    }
    if (leaders.length < 3)
      leaders.push({
        id: player.id,
        name: player.name,
        costumeId: player.costumeId,
        place: lastPlace,
        score: player.rating,
      });
    return { ...player, place: lastPlace };
  });
  return { players, leaders };
}
