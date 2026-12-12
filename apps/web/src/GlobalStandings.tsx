/** Summary for aggregate-only matches. There is deliberately no all-players dialog. */
import { countText, rankText, type GlobalBoardView, type PlayerCount } from "./matchAudience";
import "./globalStandings.css";

export function GlobalStandings({
  count,
  board,
  localId,
}: {
  count: PlayerCount;
  board: GlobalBoardView | undefined;
  localId?: string | undefined;
}): React.JSX.Element {
  const verified = board?.verified === true;
  const leaders = board?.leaders.slice(0, 3) ?? [];
  const own = board?.personal;
  const youOnPodium = leaders.some(({ id }) => id === localId);
  return (
    <section className="global-standings" aria-label="Global standings">
      <div className="global-standings-meta">
        <strong>{countText(count)} players</strong>
        {leaders.length > 0 && !verified && <span>Provisional</span>}
      </div>
      {leaders.length === 0 ? (
        <p role="status">Global standings are syncing…</p>
      ) : (
        <ol aria-label="Global podium">
          {leaders.map(({ place, id, name, score }) => (
            <li key={id} data-you={id === localId}>
              <span>{place}</span>
              <strong>
                {name}
                {id === localId && <small> · You</small>}
              </strong>
              <span>{score.toLocaleString()} pts</span>
            </li>
          ))}
        </ol>
      )}
      {own && !youOnPodium && <PersonalGlobalStanding own={own} verified={verified} />}
    </section>
  );
}

function PersonalGlobalStanding({
  own,
  verified,
}: {
  own: NonNullable<GlobalBoardView["personal"]>;
  verified: boolean;
}) {
  return (
    <div className="global-standing-you" role="group" aria-label="Your global result">
      <strong>You</strong>
      <span>{own.rank ? "Rank " + rankText(own.rank, verified) : "Rank pending"}</span>
      <span>{own.score.toLocaleString()} pts</span>
    </div>
  );
}
