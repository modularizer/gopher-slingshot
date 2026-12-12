/** Head-to-head results from this browser's ledger only. */
import { useEffect, useState } from "react";
import { loadSharedMatchScores, type SharedMatchScore } from "./matchLedger";
import "./sharedMatchHistory.css";

const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const points = new Intl.NumberFormat();

function MatchComparison({ match }: { match: SharedMatchScore }) {
  const { at, course, ownScore, peerScore } = match;
  return (
    <tr>
      <th scope="row" className="shared-matches__course">
        <b title={course}>{course}</b>
        <time dateTime={new Date(at).toISOString()}>{date.format(at)}</time>
      </th>
      <td className="shared-matches__score" data-higher={ownScore > peerScore}>
        <b>{points.format(ownScore)}</b>
      </td>
      <td className="shared-matches__score" data-higher={peerScore > ownScore}>
        <b>{points.format(peerScore)}</b>
      </td>
    </tr>
  );
}

function SharedScoreList({
  matches,
  count,
  peerName,
  showOlder,
}: {
  matches: SharedMatchScore[];
  count: number;
  peerName: string;
  showOlder: () => void;
}) {
  return (
    <div
      className="shared-matches__scroll"
      tabIndex={0}
      role="region"
      aria-label="Shared game scores"
    >
      <table className="shared-matches__table" aria-label="Shared game scores">
        <thead>
          <tr>
            <th scope="col">
              Played together <small>{matches.length}</small>
            </th>
            <th scope="col">You</th>
            <th scope="col" title={peerName}>
              {peerName}
            </th>
          </tr>
        </thead>
        <tbody>
          {matches.slice(0, count).map((match) => (
            <MatchComparison key={match.key} match={match} />
          ))}
        </tbody>
      </table>
      {count < matches.length && (
        <button type="button" className="secondary" onClick={showOlder}>
          Older games
        </button>
      )}
    </div>
  );
}

interface SharedMatchHistoryProps {
  peerId: string;
  peerName?: string;
}

export function SharedMatchHistory(props: SharedMatchHistoryProps) {
  return <PlayerHistory key={props.peerId} {...props} />;
}

function PlayerHistory({ peerId, peerName = "Them" }: SharedMatchHistoryProps) {
  const [matches, setMatches] = useState<SharedMatchScore[] | null>();
  const [count, setCount] = useState(12);
  useEffect(() => {
    let current = true;
    void loadSharedMatchScores(peerId)
      .then((scores) => {
        if (current) setMatches(scores);
      })
      .catch(() => {
        if (current) setMatches(null);
      });
    return () => {
      current = false;
    };
  }, [peerId]);

  return (
    <section className="shared-matches" aria-label="Played together">
      {!matches?.length && <h3>Played together</h3>}
      {matches === undefined ? (
        <p role="status">Checking your match history…</p>
      ) : matches === null ? (
        <p>Match history is unavailable on this device.</p>
      ) : !matches.length ? (
        <p>No completed games together recorded on this device.</p>
      ) : (
        <SharedScoreList
          matches={matches}
          count={count}
          peerName={peerName}
          showOlder={() => {
            setCount((shown) => shown + 12);
          }}
        />
      )}
    </section>
  );
}
