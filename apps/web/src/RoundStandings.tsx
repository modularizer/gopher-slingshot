/** Small round leaderboard with a full standings dialog for larger rooms. */
import { useRef, type CSSProperties } from "react";
import type { roomPodium } from "./podiumResults";

type Entries = ReturnType<typeof roomPodium>["after"];
function StandingsList({ entries, localId }: { entries: Entries; localId: string | undefined }) {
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
        </li>
      ))}
    </ol>
  );
}

export function RoundStandings({
  entries,
  localId,
}: {
  entries: Entries;
  localId: string | undefined;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  if (entries.length < 2) return null;
  const local = entries.find(({ id }) => id === localId);
  const leaders = entries.slice(0, 4);
  if (local && !leaders.includes(local)) leaders[3] = local;
  return (
    <div className="round-standings-strip">
      <StandingsList entries={leaders} localId={localId} />
      {entries.length > 4 && (
        <>
          <button
            className="secondary round-standings-open"
            aria-label={`All standings (${entries.length.toString()})`}
            type="button"
            onClick={() => modal.current?.showModal()}
          >
            +{entries.length - leaders.length}
          </button>
          <dialog className="round-standings-dialog" aria-label="All standings" ref={modal}>
            <form method="dialog">
              <button type="submit">Close</button>
            </form>
            <StandingsList entries={entries} localId={localId} />
          </dialog>
        </>
      )}
    </div>
  );
}
