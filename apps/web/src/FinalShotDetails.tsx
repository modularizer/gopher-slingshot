/** Optional, accessible score history independent of WebGL and trajectory reconstruction. */
import { useId, useRef, useState } from "react";
import { resolveOrigin } from "./launchOrigins";
import type { ArchivedShot } from "./matchHistory";
import type { RoomPlayer } from "./room";
import { ShotFactsRows } from "./ShotScoreCard";
import { digFacts } from "./shotFacts";
import { shotKindSummary } from "./shotKindSummary";
import { archivePlayerId } from "./sharedMatchPaths";

function ArchivedDigFacts({ shot }: { shot: ArchivedShot }): React.JSX.Element | null {
  if (!shot.launch || shot.launch.elevationDeg >= 0) return null;
  const origin = resolveOrigin(shot.originId);
  const target = resolveOrigin(shot.targetId);
  if (!origin || !target) return null;
  return <ShotFactsRows {...digFacts(shot.launch, origin.point, target.point)} />;
}

function DetailsRows({
  shots,
  names,
  localId,
}: {
  shots: readonly ArchivedShot[];
  names: ReadonlyMap<string, string>;
  localId: string | undefined;
}): React.JSX.Element {
  const rounds = new Map<number, ArchivedShot[]>();
  for (const shot of shots) {
    const entries = rounds.get(shot.round) ?? [];
    entries.push(shot);
    rounds.set(shot.round, entries);
  }
  return (
    <ol className="final-shot-rounds">
      {[...rounds]
        .sort(([a], [b]) => a - b)
        .map(([round, entries]) => (
          <li key={round}>
            <h4>Round {round}</h4>
            <ul>
              {entries.map((shot, index) => {
                const id = archivePlayerId(shot, localId);
                return (
                  <li key={JSON.stringify([id, index])}>
                    <strong>{id ? (names.get(id) ?? "Player") : "Player"}</strong>
                    <span>
                      {shot.launch
                        ? (resolveOrigin(shot.originId)?.name ?? "Launch") +
                          " → " +
                          (resolveOrigin(shot.targetId)?.name ?? "Target")
                        : "No shot"}
                    </span>
                    <span>{shot.score.toLocaleString()} pts</span>
                    <ArchivedDigFacts shot={shot} />
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
    </ol>
  );
}

export function FinalShotDetails({
  shots,
  players,
  localId,
  selectedId,
  compact = false,
}: {
  shots: readonly ArchivedShot[];
  players: readonly RoomPlayer[];
  localId: string | undefined;
  selectedId: string | undefined;
  compact?: boolean;
}): React.JSX.Element | null {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const title = useId();
  if (!shots.length) return null;
  const visibleShots = selectedId
    ? shots.filter((shot) => archivePlayerId(shot, localId) === selectedId)
    : shots;
  return (
    <>
      <button
        className="secondary final-shot-details-trigger"
        ref={trigger}
        aria-haspopup="dialog"
        aria-label="Shot details"
        title={compact ? "Shot details" : undefined}
        type="button"
        onClick={() => {
          dialog.current?.showModal();
          setOpen(true);
        }}
      >
        {compact ? (
          <svg
            width="19"
            height="19"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M4 7h16M4 12h16M4 17h16M7 5v4m9 1v4M9 15v4" />
          </svg>
        ) : (
          "Shot details"
        )}
      </button>
      <dialog
        ref={dialog}
        className="final-shot-dialog"
        aria-labelledby={title}
        onClose={() => {
          setOpen(false);
          trigger.current?.focus();
        }}
      >
        <header>
          <h2 id={title}>Shot details</h2>
          <button
            className="secondary"
            type="button"
            aria-label="Close shot details"
            autoFocus
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </header>
        <div className="final-shot-dialog-scroll">
          {open && (
            <>
              <p className="shot-kind-summary muted">{shotKindSummary(visibleShots)}</p>
              {visibleShots.length ? (
                <DetailsRows
                  shots={visibleShots}
                  names={new Map(players.map(({ id, name }) => [id, name]))}
                  localId={localId}
                />
              ) : (
                <p>No shots recorded for this player.</p>
              )}
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
