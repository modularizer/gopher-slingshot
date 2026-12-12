/** Small round leaderboard with a full standings dialog for larger rooms. */
import type { CSSProperties } from "react";
import { allowFullList } from "./matchAudience";
import { StandingsDialog } from "./StandingsDialog";
import { podiumAndViewer, type roomPodium } from "./podiumResults";
import type { RoundGlobeShot } from "./roundGlobe";
import { displayRange } from "./rangeIntent";
import "./compactMatchResults.css";

type Entries = ReturnType<typeof roomPodium>["after"];
type Shot = Pick<RoundGlobeShot, "fired" | "missMeters" | "headingErrorDeg">;

function PlayerShotAccuracy({ shot }: { shot: Shot | undefined }) {
  if (!shot) return null;
  if (!shot.fired) return <span className="round-standing-accuracy">No shot</span>;
  return (
    <span className="round-standing-accuracy" aria-label="This round's shot accuracy">
      <span>
        {shot.missMeters == null ? "No landing" : `${displayRange(shot.missMeters)} away`}
      </span>
      {shot.headingErrorDeg !== undefined && (
        <span>{shot.headingErrorDeg.toFixed(1)}° off heading</span>
      )}
    </span>
  );
}

function StandingsList({
  entries,
  localId,
  byId,
}: {
  entries: Entries;
  localId: string | undefined;
  byId: ReadonlyMap<string, Shot>;
}) {
  return (
    <ol
      className="round-standings-list"
      aria-label="Player standings"
      style={{ "--standings-count": entries.length } as CSSProperties}
    >
      {entries.map(({ id, name, score, color, place }) => (
        <li key={id} data-you={id === localId} style={{ borderInlineStartColor: color }}>
          <span className="round-standings-name">
            {place}. {name}
            {id === localId && <span className="visually-hidden"> (you)</span>}
          </span>
          <strong>{score.toLocaleString()}</strong>
          <PlayerShotAccuracy shot={byId.get(id)} />
        </li>
      ))}
    </ol>
  );
}

export function RoundStandings({
  entries,
  localId,
  shots,
}: {
  entries: Entries;
  localId: string | undefined;
  shots?: readonly RoundGlobeShot[] | undefined;
}) {
  if (entries.length < 2) return null;
  const byId = new Map(shots?.map((shot) => [shot.playerId, shot]));
  const leaders = podiumAndViewer(entries, localId);
  return (
    <div className="round-standings-strip">
      <StandingsList entries={leaders} localId={localId} byId={byId} />
      {entries.length > leaders.length && allowFullList(entries.length) && (
        <StandingsDialog
          buttonClass="round-standings-open"
          dialogClass="round-standings-dialog"
          count={entries.length}
          label={"+" + (entries.length - leaders.length).toString()}
        >
          {() => <StandingsList entries={entries} localId={localId} byId={byId} />}
        </StandingsDialog>
      )}
      {!allowFullList(entries.length) && (
        <span className="standings-count-note">{entries.length.toLocaleString()} players</span>
      )}
    </div>
  );
}
