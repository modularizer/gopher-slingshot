/** A saved game uses the real podium and globe without the live ceremony's page chrome. */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { FinalShotDetails } from "../FinalShotDetails";
import { roomPodium } from "../podiumResults";
import { RecapShare } from "../RecapShare";
import { ResultsPodium } from "../ResultsPodium";
import { roomPlayerColors } from "../roomMatchColors";
import { sharedPathJobs } from "../sharedMatchPaths";
import { historyGameName, type SavedMatch } from "./matchLedger";
import { FinalMatchProgress } from "./FinalMatchProgress";
import "../compactMatchResults.css";
import "./archivedGameResults.css";

const SharedFinalGlobe = lazy(() => import("../SharedFinalGlobe"));

function BackIcon() {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m15 5-7 7 7 7" />
    </svg>
  );
}

export default function ArchivedGameResults({
  match,
  back,
}: {
  match: SavedMatch;
  back: () => void;
}) {
  const { state, shots, localId } = match;
  const [selected, select] = useState<string>();
  const heading = useRef<HTMLHeadingElement>(null);
  const players = useMemo(() => roomPodium(state).after, [state]);
  const jobs = useMemo(
    () => sharedPathJobs(shots, localId, roomPlayerColors(state)),
    [localId, shots, state],
  );
  const chosen = players.find(({ id }) => id === selected);
  const player = players.find(({ id }) => id === localId);
  const shareShots = useMemo(
    () => shots.filter(({ playerId }) => (playerId ?? localId) === localId),
    [localId, shots],
  );
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);
  return (
    <section className="archived-game-results compact-match-results" aria-label="Final standings">
      <header className="archived-game-tools">
        <button
          type="button"
          className="secondary"
          onClick={back}
          aria-label="Back to games"
          title="Back to games"
        >
          <BackIcon />
        </button>
        <h2 ref={heading} tabIndex={-1} title={historyGameName(state)}>
          {historyGameName(state)}
        </h2>
        <FinalShotDetails
          compact
          shots={shots}
          players={state.players}
          localId={localId}
          selectedId={selected}
        />
        <RecapShare
          name={player?.name ?? ""}
          officialTotal={player?.score}
          shots={shareShots}
          tolerance={state.toleranceDegrees}
          scoringRule={state.scoringRule}
          rounds={state.rounds}
          selectedDaily={state.dailyCourse}
        />
      </header>
      <div className="match-results-layout">
        <div className="final-standings-content">
          <ResultsPodium
            before={players}
            after={players}
            localId={localId}
            selectedId={selected}
            compactStandings={players.length > 6}
            onSelect={(id) => {
              select((prior) => (prior === id ? undefined : id));
            }}
          />
          <div className="standings-score-actions">
            <FinalMatchProgress state={state} localId={localId} shots={shots} archived />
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
            compact
            jobs={jobs}
            selectedId={selected}
            selectedName={chosen?.name}
            clearSelection={() => {
              select(undefined);
            }}
          />
        </Suspense>
      </div>
    </section>
  );
}
