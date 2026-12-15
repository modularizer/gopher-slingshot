/** Show the player’s final shot score beside comparable results on this device. */
import { useEffect, useId, useRef, useState } from "react";
import type { ArchivedShot } from "../matchHistory";
import type { RoomState } from "../room";
import { loadSavedMatches, savedMatchKey, type SavedMatch } from "./matchLedger";
import { comparableMatchTotal, compareMatch, type MatchComparison } from "./matchComparison";
import { MatchScoreHistory } from "./MatchScoreHistory";
import "./finalMatchProgress.css";

const points = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });

function signed(value: number): string {
  return (value > 0 ? "+" : value < 0 ? "−" : "") + points.format(Math.abs(value));
}

function ComparisonDetails({ comparison }: { comparison: MatchComparison }) {
  const { current, usual, best, count } = comparison;
  return (
    <>
      <dl className="match-progress-scores">
        <div>
          <dt>This game</dt>
          <dd>
            {points.format(current)} <small>pts</small>
          </dd>
        </div>
        {usual !== undefined && best !== undefined && (
          <>
            <div>
              <dt>Usual</dt>
              <dd>
                {points.format(usual)} <small>pts</small>
              </dd>
              <span>{signed(current - usual)} this game</span>
            </div>
            <div>
              <dt>Previous best</dt>
              <dd>
                {points.format(best)} <small>pts</small>
              </dd>
              <span>
                {current > best
                  ? `New best by ${points.format(current - best)}`
                  : current < best
                    ? `${points.format(best - current)} away`
                    : "Personal best tied"}
              </span>
            </div>
          </>
        )}
      </dl>
      {count ? (
        <>
          <MatchScoreHistory comparison={comparison} />
          <p className="match-progress-note">
            Usual is your median across {count} earlier {count === 1 ? "game" : "games"} with
            matching rules and round count.
          </p>
        </>
      ) : (
        <p className="match-progress-note">
          No earlier games with matching rules on this device yet. Finish another to see how you
          compare.
        </p>
      )}
    </>
  );
}

export function FinalMatchProgress({
  state,
  localId,
  shots,
  archived,
}: {
  state: RoomState;
  localId: string | undefined;
  shots: readonly ArchivedShot[];
  archived: boolean;
}): React.JSX.Element | null {
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState<readonly SavedMatch[] | null>();
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const key = savedMatchKey(state);
  const total = localId === undefined ? undefined : comparableMatchTotal(state, localId, shots);
  useEffect(() => {
    if (total === undefined) return;
    let alive = true;
    void loadSavedMatches().then(
      (matches) => {
        if (alive) setHistory(matches);
      },
      () => {
        if (alive) setHistory(null);
      },
    );
    return () => {
      alive = false;
    };
  }, [key, total]);
  if (total === undefined) return null;
  const comparison = history && compareMatch(state, total, history, archived);
  return (
    <>
      <button
        className="secondary match-progress-trigger"
        type="button"
        aria-label="Your progress"
        aria-haspopup="dialog"
        ref={button}
        onClick={() => {
          dialog.current?.showModal();
          setOpen(true);
        }}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M3.5 18.5h17M5 15l4.5-4 3.5 2.5 6-7M15.5 6.5H19v3.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span>Progress</span>
      </button>
      <dialog
        ref={dialog}
        className="final-shot-dialog match-progress-dialog"
        aria-labelledby={title}
        onClose={() => {
          setOpen(false);
          button.current?.focus();
        }}
      >
        <header>
          <h2 id={title}>Your progress</h2>
          <button
            className="secondary"
            type="button"
            aria-label="Close progress"
            autoFocus
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </header>
        <div className="final-shot-dialog-scroll">
          {open &&
            (comparison ? (
              <ComparisonDetails comparison={comparison} />
            ) : (
              <p role="status">
                {history === null
                  ? "Match history couldn’t be opened."
                  : "Opening your match history…"}
              </p>
            ))}
        </div>
      </dialog>
    </>
  );
}
