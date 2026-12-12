/** Reuse the real podium for the known global leaders, without presenting a local table as world ranks. */
import { matchesAudience, type MatchAudience } from "./matchAudience";
import { GlobalStandings } from "./GlobalStandings";
import { ResultsPodium } from "./ResultsPodium";
import type { RoomState } from "./room";

export function GlobalRoundStandings({
  state,
  audience,
  onSettled,
  localId,
}: {
  state: RoomState;
  audience: MatchAudience;
  onSettled: () => void;
  localId: string | undefined;
}): React.JSX.Element {
  const round = audience.round;
  const board =
    matchesAudience(audience, state.matchId) && round?.index === state.round
      ? round.board
      : undefined;
  return (
    <div className="round-merged-standings">
      <div className="round-scores-podium">
        <ResultsPodium before={[]} after={board?.leaders ?? []} hideRows onSettled={onSettled} />
      </div>
      <GlobalStandings count={audience.count} board={board} localId={localId} />
    </div>
  );
}
