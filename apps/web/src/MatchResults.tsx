/** Final game ceremony for multiplayer rooms, followed by the complete score table. */
import { useEffect, useRef, useState } from "react";
import type { RoomState } from "./room";
import { roomPodium } from "./podiumResults";
import { FinalMatchGlobe } from "./FinalMatchGlobe";
import type { ArchivedShot } from "./matchHistory";
import { RecapShare } from "./RecapShare";
import { ResultsPodium } from "./ResultsPodium";
import { shotKindSummary } from "./shotKindSummary";

function ShotsPanel({
  shown,
  shots,
}: {
  shown: { id: string; name: string; color?: string | undefined } | undefined;
  shots: readonly ArchivedShot[];
}): React.JSX.Element {
  return (
    <div className="match-results-shots">
      {shown && <p className="shot-kind-summary muted">{shotKindSummary(shots)}</p>}
      {shots.length > 0 ? (
        <FinalMatchGlobe key={shown?.id} archive={shots} playerColor={shown?.color} />
      ) : (
        <p className="muted">No shots recorded for this player.</p>
      )}
    </div>
  );
}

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
  /** Every player's archived shots; pick a row in the standings to browse theirs. */
  allShots: readonly ArchivedShot[];
  onLobby?: (() => void) | undefined;
  lobbyLabel: string;
  /** Start another match with the same room settings straight away. */
  onPlayAgain?: (() => void) | undefined;
}): React.JSX.Element {
  const panel = useRef<HTMLElement>(null);
  const { after } = roomPodium(state);
  const [picked, setPicked] = useState(localId);
  const shown = after.find(({ id }) => id === picked) ?? after.find(({ id }) => id === localId);
  const shots = allShots.filter(({ playerId }) => (playerId ?? localId) === shown?.id);
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
    panel.current?.scrollIntoView({ block: "start" });
  }, []);
  return (
    <section className="match-results" aria-label="Final results" ref={panel} tabIndex={-1}>
      <p className="match-results-kicker">{state.rounds} rounds complete</p>
      <h2>Final standings</h2>
      <div className="match-results-layout">
        <ResultsPodium
          before={[]}
          after={after}
          localId={localId}
          selectedId={shown?.id}
          onSelect={setPicked}
        />
        <ShotsPanel shown={shown} shots={shots} />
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
