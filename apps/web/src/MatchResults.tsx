/** Final game ceremony for multiplayer rooms, followed by the complete score table. */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { RoomState } from "./room";
import { roomPodium } from "./podiumResults";
import { FinalShotDetails } from "./FinalShotDetails";
import type { ArchivedShot } from "./matchHistory";
import { RecapShare } from "./RecapShare";
import { ResultsPodium } from "./ResultsPodium";
import { roomPlayerColors } from "./roomMatchColors";
import { sharedPathJobs } from "./sharedMatchPaths";
import "./compactMatchResults.css";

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
  return (
    <div className="match-results-actions">
      {share}
      {onPlayAgain && (
        <button type="button" onClick={onPlayAgain}>
          Play again
        </button>
      )}
      {onLobby && (
        <button type="button" className={onPlayAgain ? "secondary" : undefined} onClick={onLobby}>
          {lobbyLabel}
        </button>
      )}
    </div>
  );
}

function MatchResults({
  state,
  localId,
  allShots,
  onLobby,
  lobbyLabel,
  onPlayAgain,
}: {
  state: RoomState;
  localId: string | undefined;
  /** Every player's archived shots; standings rows optionally isolate their paths. */
  allShots: readonly ArchivedShot[];
  onLobby?: (() => void) | undefined;
  lobbyLabel: string;
  /** Start another match with the same room settings straight away. */
  onPlayAgain?: (() => void) | undefined;
}): React.JSX.Element {
  const panel = useRef<HTMLElement>(null);
  const { after } = roomPodium(state);
  const [picked, setPicked] = useState<string>();
  const shown = after.find(({ id }) => id === picked);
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
          <FinalShotDetails
            shots={allShots}
            players={state.players}
            localId={localId}
            selectedId={shown?.id}
          />
        </div>
      </header>
      <div className="match-results-layout">
        <ResultsPodium
          before={[]}
          after={after}
          localId={localId}
          selectedId={shown?.id}
          onSelect={(id) => {
            setPicked(picked === id ? undefined : id);
          }}
        />
        <Suspense
          fallback={
            <p className="shared-final-loading-placeholder" role="status">
              Opening the match globe…
            </p>
          }
        >
          <SharedFinalGlobe
            jobs={jobs}
            selectedId={shown?.id}
            selectedName={shown?.name}
            clearSelection={() => {
              setPicked(undefined);
            }}
          />
        </Suspense>
      </div>
      <ResultActions
        onLobby={onLobby}
        lobbyLabel={lobbyLabel}
        onPlayAgain={onPlayAgain}
        share={
          localId && (
            <RecapShare
              name={state.players.find(({ id }) => id === localId)?.name ?? ""}
              tolerance={state.toleranceDegrees}
              scoringRule={state.scoringRule}
              rounds={state.rounds}
              selectedDaily={state.dailyCourse}
              shots={allShots.filter(({ playerId }) => (playerId ?? localId) === localId)}
            />
          )
        }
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
}: {
  match: FinishedMatch;
  live: RoomState | null;
  localId: string;
  close: () => void;
  playAgain?: (() => void) | undefined;
}): React.JSX.Element {
  return (
    <main>
      <section className="panel">
        <MatchResults
          state={match.state}
          localId={localId}
          allShots={match.allShots}
          onLobby={close}
          lobbyLabel="Return to lobby"
          onPlayAgain={live?.phase === "complete" ? playAgain : undefined}
        />
      </section>
    </main>
  );
}
