/** Browse all scores and the same original standings view used by History. */
import { lazy, Suspense, useEffect, useState } from "react";
import { loadSavedMatch, type SavedMatch } from "./matchLedger";
import type { LeagueMatch } from "./leagueHistory";

const FinishedRoomReview = lazy(async () => ({
  default: (await import("../MatchResults")).FinishedRoomReview,
}));
const date = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});
const number = new Intl.NumberFormat();

function FullLeagueResult({ id, back }: { id: string; back: () => void }) {
  const [saved, setSaved] = useState<SavedMatch | null>();
  useEffect(() => {
    let active = true;
    void loadSavedMatch(id)
      .then((value) => {
        if (active) setSaved(value ?? null);
      })
      .catch(() => {
        if (active) setSaved(null);
      });
    return () => {
      active = false;
    };
  }, [id]);
  if (saved === undefined) return <p role="status">Opening results…</p>;
  if (!saved)
    return (
      <div className="league-panel">
        <button type="button" className="secondary league-back" onClick={back}>
          ‹ Game scores
        </button>
        <p>Full results couldn’t be opened.</p>
      </div>
    );
  return (
    <div className="match-history league-full-result">
      <Suspense fallback={<p role="status">Opening results…</p>}>
        <FinishedRoomReview
          match={{
            state: saved.state,
            shots: saved.shots.filter((shot) => (shot.playerId ?? saved.localId) === saved.localId),
            allShots: saved.shots,
          }}
          live={null}
          localId={saved.localId}
          close={back}
          lobbyLabel="Back to game scores"
        />
      </Suspense>
    </div>
  );
}

export function LeagueMatchScores({
  match,
  localId,
  back,
}: {
  match: LeagueMatch;
  localId?: string | undefined;
  back?: (() => void) | undefined;
}) {
  const [full, setFull] = useState(false);
  if (full)
    return (
      <FullLeagueResult
        id={match.key}
        back={() => {
          setFull(false);
        }}
      />
    );
  return (
    <section className="league-match-details" aria-label="Saved game results">
      {back && (
        <button className="secondary league-back" type="button" onClick={back}>
          ‹ Games
        </button>
      )}
      <div className="league-match-heading">
        <b>{match.course}</b>
        <time>{date.format(match.at)}</time>
      </div>
      <ol className="league-scores">
        {[...match.players]
          .sort((a, b) => b.score - a.score)
          .map((player) => (
            <li key={player.id} data-you={player.id === localId}>
              <span title={player.name}>
                {player.name}
                {player.id === localId && <small> you</small>}
              </span>
              <b>{number.format(player.score)} pts</b>
            </li>
          ))}
      </ol>
      <button
        type="button"
        className="secondary league-back"
        onClick={() => {
          setFull(true);
        }}
      >
        Full results
      </button>
    </section>
  );
}
