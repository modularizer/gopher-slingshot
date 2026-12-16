/** Final game ceremony for multiplayer rooms, followed by the complete score table. */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { RoomState } from "./room";
import { roomPodium } from "./podiumResults";
import { FinalShotDetails } from "./FinalShotDetails";
import type { ArchivedShot } from "./matchHistory";
import { podiumRaid } from "./robinHoodRaid";
import { RobinHoodStandings } from "./RobinHoodStandings";
import { RecapShare } from "./RecapShare";
import { challengeForFinalShot } from "./challenge/shotChallenge";
import { gameChallengeFor } from "./challenge/gameChallengeCourse";
import { ResultsPodium } from "./ResultsPodium";
import { roomPlayerColors } from "./roomMatchColors";
import { sharedPathJobs } from "./sharedMatchPaths";
import "./compactMatchResults.css";
import { matchesAudience, useMatchAudience } from "./matchAudience";
import { FinalMatchProgress } from "./playerProgress/FinalMatchProgress";
import { LeagueShortcut } from "./playerProgress/LeagueShortcut";
import { RoomProfileProvider } from "./playerProgress/RoomProfileProvider";
import { GlobalStandings } from "./GlobalStandings";
import { SuddenDeath } from "./SuddenDeathView";
import { shootoutCast } from "./suddenDeath";

const SharedFinalGlobe = lazy(() => import("./SharedFinalGlobe"));

function ResultActions({
  onLobby,
  lobbyLabel,
  onPlayAgain,
  share,
}: {
  onLobby: (() => void) | undefined;
  lobbyLabel: string;
  onPlayAgain: (() => void) | undefined;
  share?: React.ReactNode;
}): React.JSX.Element {
  const primary = onPlayAgain ?? onLobby;
  return (
    <footer className="match-results-actions final-results-footer">
      {primary && (
        <button type="button" className="final-results-primary" onClick={primary}>
          {onPlayAgain ? "Play again" : lobbyLabel}
        </button>
      )}
      {share}
    </footer>
  );
}

function useMatchStandings(state: RoomState) {
  const audience = useMatchAudience(state.code);
  const board = audience && matchesAudience(audience, state.matchId) ? audience.final : undefined;
  const after = audience ? (board?.leaders ?? []) : roomPodium(state).after;
  const [picked, setPicked] = useState<string>();
  return {
    audience,
    board,
    after,
    shown: after.find(({ id }) => id === picked),
    clear: () => {
      setPicked(undefined);
    },
    select: audience
      ? undefined
      : (id: string) => {
          setPicked((prev) => (prev === id ? undefined : id));
        },
  };
}

function MatchRecapShare({
  state,
  localId,
  allShots,
}: {
  state: RoomState;
  localId: string | undefined;
  allShots: readonly ArchivedShot[];
}): React.JSX.Element | null {
  if (!localId) return null;
  const player = state.players.find(({ id }) => id === localId);
  const shots = allShots.filter(({ playerId }) => (playerId ?? localId) === localId);
  return (
    <RecapShare
      name={player?.name ?? ""}
      officialTotal={player?.total}
      tolerance={state.toleranceDegrees}
      scoringRule={state.scoringRule}
      rounds={state.rounds}
      selectedDaily={state.dailyCourse}
      shots={shots}
      challenge={gameChallengeFor(state, localId, shots)}
      finalShot={challengeForFinalShot(state, localId, shots)}
    />
  );
}

function MatchResults({
  state,
  localId,
  allShots,
  onLobby,
  lobbyLabel,
  onPlayAgain,
  showLeague,
  archived,
  courtroom,
}: {
  state: RoomState;
  localId: string | undefined;
  /** Every player's archived shots; standings rows optionally isolate their paths. */
  allShots: readonly ArchivedShot[];
  onLobby?: (() => void) | undefined;
  lobbyLabel: string;
  /** Start another match with the same room settings straight away. */
  onPlayAgain?: (() => void) | undefined;
  showLeague: boolean;
  archived: boolean;
  courtroom?: React.ReactNode;
}): React.JSX.Element {
  const panel = useRef<HTMLElement>(null);
  const standings = useMatchStandings(state);
  const { audience, board, after, shown } = standings;
  const shootout = audience ? undefined : shootoutCast(state, localId, after, allShots);
  const jobs = useMemo(
    () => sharedPathJobs(allShots, localId, roomPlayerColors(state)),
    [allShots, localId, state],
  );
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
    panel.current?.scrollIntoView({ block: "start" });
  }, []);
  return (
    <section
      className="match-results compact-match-results"
      aria-label="Final results"
      ref={panel}
      tabIndex={-1}
    >
      <header className="compact-match-heading">
        <h2>Final standings</h2>
        <div className="compact-match-meta">
          <span>
            {state.rounds} {state.rounds === 1 ? "round" : "rounds"}
          </span>
          <LeagueShortcut state={state} localId={localId} enabled={showLeague} />
          <FinalShotDetails
            shots={allShots}
            players={state.players}
            localId={localId}
            selectedId={shown?.id}
          />
        </div>
      </header>
      <div className="match-results-layout">
        <div className="final-standings-content">
          <ResultsPodium
            compactStandings
            robinHood={podiumRaid(state, !audience)}
            before={[]}
            after={after}
            localId={localId}
            selectedId={shown?.id}
            hideRows={Boolean(audience)}
            onSelect={standings.select}
          />
          {audience ? (
            <GlobalStandings count={audience.count} board={board} localId={localId} />
          ) : (
            <RobinHoodStandings state={state} localId={localId} />
          )}
          <div className="standings-score-actions">
            {!audience && courtroom}
            <FinalMatchProgress
              state={state}
              localId={localId}
              shots={allShots}
              archived={archived}
            />
            {shootout && <SuddenDeath cast={shootout} />}
          </div>
        </div>
        <Suspense
          fallback={
            <p className="shared-final-loading-placeholder" role="status">
              Opening the match globe…
            </p>
          }
        >
          <SharedFinalGlobe
            jobs={jobs}
            groupOnly={Boolean(audience)}
            selectedId={shown?.id}
            selectedName={shown?.name}
            clearSelection={standings.clear}
          />
        </Suspense>
      </div>
      <ResultActions
        onLobby={onLobby}
        lobbyLabel={lobbyLabel}
        onPlayAgain={onPlayAgain}
        share={<MatchRecapShare state={state} localId={localId} allShots={allShots} />}
      />
    </section>
  );
}

export interface FinishedMatch {
  state: RoomState;
  shots: readonly ArchivedShot[];
  allShots: readonly ArchivedShot[];
}

export function FinishedRoomReview({
  match,
  live,
  localId,
  close,
  playAgain,
  lobbyLabel = "Return to lobby",
  courtroom,
}: {
  match: FinishedMatch;
  live: RoomState | null;
  localId: string;
  close: () => void;
  playAgain?: (() => void) | undefined;
  lobbyLabel?: string;
  courtroom?: React.ReactNode;
}): React.JSX.Element {
  const review = (
    <main>
      <section className="panel">
        <MatchResults
          state={match.state}
          localId={localId}
          allShots={match.allShots}
          onLobby={live === null ? close : undefined}
          lobbyLabel={lobbyLabel}
          onPlayAgain={live?.phase === "complete" ? playAgain : undefined}
          showLeague={live !== null}
          archived={live === null}
          courtroom={courtroom}
        />
      </section>
    </main>
  );
  return live ? (
    <RoomProfileProvider state={match.state} localId={localId}>
      {review}
    </RoomProfileProvider>
  ) : (
    review
  );
}
