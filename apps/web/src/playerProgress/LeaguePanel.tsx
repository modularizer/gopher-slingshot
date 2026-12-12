/** Browse detected groups and their actual saved scores. Nothing is shared off the device. */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { playProfileCue } from "../audio/profileAudio";
import { placeLeaguePlayers } from "./leaguePlacement";
import { CourseHistoryIcon } from "./CourseHistoryIcon";
import { groupName } from "./LeagueHeading";
import { LeagueMark } from "./LeagueMark";
import { type LeagueMatch, type LeagueSuggestion, type LocalLeague } from "./leagueHistory";
import "./leaguePanel.css";

import { LeagueMatchScores } from "./LeagueMatchScores";
import { loadLeagueHistory } from "./leagueSource";

export type LeagueView = "standings" | "games";
const date = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});
const number = new Intl.NumberFormat();
const rating = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const PodiumScene = lazy(() => import("../gopher/PodiumScene"));
const emptyStage: readonly [] = [];

function LeagueStandings({
  league,
  localId,
  enter,
  settled,
}: {
  league: LocalLeague;
  localId?: string | undefined;
  enter: boolean;
  settled: () => void;
}) {
  const [playEntrance] = useState(enter);
  const { players, leaders } = useMemo(
    () => placeLeaguePlayers(league.standings),
    [league.standings],
  );
  return (
    <>
      {leaders.length > 0 && (
        <div
          className="league-podium"
          role="img"
          aria-label={`League podium: ${leaders.map(({ place, name }) => `#${String(place)} ${name}`).join(", ")}`}
        >
          <Suspense fallback={<div className="league-podium-loading" aria-hidden="true" />}>
            <PodiumScene
              before={playEntrance ? emptyStage : leaders}
              after={leaders}
              silent
              onSettled={settled}
            />
          </Suspense>
        </div>
      )}
      <div
        className="league-standings-scroll"
        tabIndex={0}
        role="region"
        aria-label="League leaderboard"
      >
        <table className="league-standings" aria-label="League leaderboard">
          <thead>
            <tr>
              <th scope="col" colSpan={2}>
                Player
              </th>
              <th scope="col">Games</th>
              <th scope="col">Rating</th>
            </tr>
          </thead>
          <tbody>
            {players.map((player) => (
              <tr key={player.id} data-you={player.id === localId}>
                <td className="league-place">
                  <span data-place={player.place}>{player.place ?? "—"}</span>
                </td>
                <th scope="row">
                  <span title={player.name}>{player.name}</span>
                  {player.id === localId && <small>you</small>}
                  {player.provisional && <small>provisional</small>}
                </th>
                <td>{number.format(player.games)}</td>
                <td className="league-rating">{rating.format(player.rating)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="league-note">
        Average finish, out of 100. Missed games don’t count. Provisional until 3 games.
      </p>
    </>
  );
}

function LeagueGames({
  matches,
  localId,
}: {
  matches: readonly LeagueMatch[];
  localId?: string | undefined;
}) {
  const [game, setGame] = useState<LeagueMatch>();
  const [limit, setLimit] = useState(20);
  if (game)
    return (
      <LeagueMatchScores
        match={game}
        localId={localId}
        back={() => {
          setGame(undefined);
        }}
      />
    );
  return (
    <div aria-label="Past league games" className="league-games">
      <ol>
        {matches.slice(0, limit).map((match) => {
          const best = Math.max(...match.players.map((player) => player.score));
          const winners = match.players.filter((player) => player.score === best);
          const own = match.players.find((player) => player.id === localId);
          return (
            <li key={match.key}>
              <button
                type="button"
                onClick={() => {
                  setGame(match);
                }}
                aria-label={`Results for ${match.course}, ${date.format(match.at)}`}
              >
                <CourseHistoryIcon course={match.courseId ?? ""} />
                <span className="league-game-course">
                  <b>{match.course}</b>
                  <time>{date.format(match.at)}</time>
                </span>
                <span className="league-game-leader">
                  <b>{winners.length > 1 ? "Tie" : winners[0]?.name}</b>
                  <small>
                    {own
                      ? number.format(own.score) + " your pts"
                      : String(match.players.length) + " players"}
                  </small>
                </span>
                <span aria-hidden="true" className="league-arrow">
                  ›
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {matches.length > limit && (
        <button
          type="button"
          className="secondary league-older"
          onClick={() => {
            setLimit(limit + 20);
          }}
        >
          Show older games
        </button>
      )}
    </div>
  );
}

export function LeagueDetails({
  league,
  localId,
  initial = "standings",
}: {
  league: LocalLeague;
  localId?: string | undefined;
  initial?: LeagueView;
}) {
  const [page, setPage] = useState<LeagueView>(initial);
  const debuted = useRef(false);
  return (
    <div className="league-detail">
      <div className="league-detail-body" key={page}>
        {page === "standings" ? (
          <LeagueStandings
            league={league}
            localId={localId}
            enter={!debuted.current}
            settled={() => {
              debuted.current = true;
            }}
          />
        ) : (
          <LeagueGames matches={league.matches} localId={localId} />
        )}
      </div>
      <div className="league-toggle" role="group" aria-label="League view">
        <button
          type="button"
          aria-pressed={page === "standings"}
          onClick={() => {
            if (page !== "standings") playProfileCue("tab");
            setPage("standings");
          }}
        >
          Standings
        </button>
        <button
          type="button"
          aria-pressed={page === "games"}
          onClick={() => {
            if (page !== "games") playProfileCue("tab");
            setPage("games");
          }}
        >
          Past games
        </button>
      </div>
    </div>
  );
}

export function SuggestedLeague({
  suggestion,
  localId,
  initial,
}: {
  suggestion: LeagueSuggestion;
  localId?: string | undefined;
  initial: LeagueView;
}) {
  if (suggestion.kind === "league")
    return <LeagueDetails league={suggestion.league} localId={localId} initial={initial} />;
  return (
    <div className="league-panel">
      <p className="league-note">
        {suggestion.shared} of {suggestion.currentSize} players were in this earlier game.
      </p>
      <LeagueMatchScores match={suggestion.match} localId={localId} />
    </div>
  );
}

export default function LeaguePanel({
  localId,
  onOpen,
}: {
  localId?: string | undefined;
  onOpen: (league: LocalLeague, trigger: HTMLButtonElement) => void;
}) {
  const [leagues, setLeagues] = useState<LocalLeague[]>();
  const [failure, setFailure] = useState(false);
  useEffect(() => {
    let current = true;
    void loadLeagueHistory()
      .then((rows) => {
        if (current) setLeagues(rows);
      })
      .catch(() => {
        if (current) setFailure(true);
      });
    return () => {
      current = false;
    };
  }, []);
  if (!leagues)
    return (
      <p role="status">{failure ? "Couldn’t open league history." : "Finding playing groups…"}</p>
    );
  if (!leagues.length)
    return (
      <p className="league-note">
        Play a few games with the same group and it’ll show up here automatically.
      </p>
    );
  return (
    <ol className="league-list" aria-label="Detected leagues">
      {leagues.map((league) => (
        <li key={league.id}>
          <button
            type="button"
            onClick={(event) => {
              onOpen(league, event.currentTarget);
            }}
          >
            <span className="league-pennant">
              <LeagueMark size={23} />
            </span>
            <span className="league-list-name">
              <b>{groupName(league, localId)}</b>
              <small>
                {league.matches.length} games · {league.coreIds.length} regulars
              </small>
            </span>
            <span aria-hidden="true" className="league-arrow">
              ›
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}
