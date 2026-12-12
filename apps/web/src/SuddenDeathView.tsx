/** Opt-in, local post-match joke. The only state this dialog writes is its own playback state. */
import { lazy, Suspense, useRef, useState } from "react";
import type { ShootoutBeat } from "./gopher/SuddenDeathScene";
import type { ShootoutCast } from "./suddenDeath";
import "./suddenDeath.css";

const Stadium = lazy(() => import("./gopher/SuddenDeathScene"));
type Beat = "loading" | ShootoutBeat;
const pitchCall: Record<Beat, string> = {
  loading: "Opening the pitch…",
  opening: "One penalty each. You’re up first.",
  saved: "Saved!",
  return: "Now it’s their turn.",
  goal: "Goal!",
  finished: "Same winner. Different sport.",
  unavailable: "The pitch is closed.",
};

function ShootoutBoard({ name, beat }: { name: string; beat: Beat }) {
  const winnerScored = beat === "finished" || beat === "goal";
  const playerKicked = winnerScored || beat === "saved" || beat === "return";
  return (
    <div className="sudden-death-board" aria-label="Shootout score">
      <span className="sudden-death-board-name">You</span>
      <span className="sudden-death-board-score">{playerKicked ? "0" : "–"}</span>
      <span className="sudden-death-board-score">{winnerScored ? "1" : "–"}</span>
      <span className="sudden-death-board-name" title={name}>
        {name}
      </span>
    </div>
  );
}

export function SuddenDeath({ cast }: { cast: ShootoutCast }): React.JSX.Element {
  const button = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [game, setGame] = useState<ShootoutCast>();
  const [beat, setBeat] = useState<Beat>("loading");
  const finished = beat === "finished";
  const done = finished || beat === "unavailable";
  return (
    <>
      <button
        className="secondary sudden-death-trigger"
        type="button"
        ref={button}
        aria-haspopup="dialog"
        aria-expanded={game !== undefined}
        onClick={() => {
          setGame(cast);
          setBeat("loading");
          dialog.current?.showModal();
        }}
      >
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="9.25" />
          <path d="m12 8 3.9 2.8-1.5 4.6H9.6l-1.5-4.6zM12 8V2.75m3.9 8 4.9-1.5m-6.4 6.1 2.85 4.15m-7.65-4.15-2.85 4.15m1.35-8.75L3.2 9.25" />
        </svg>
        Sudden death round
      </button>
      <dialog
        className="sudden-death-dialog"
        ref={dialog}
        aria-labelledby="shootout-title"
        onClose={() => {
          setGame(undefined);
          button.current?.focus();
        }}
      >
        {game && (
          <>
            <header>
              <h2 id="shootout-title">Sudden death round</h2>
              <form method="dialog">
                <button type="submit" className="secondary" aria-label="Close shootout" autoFocus>
                  ×
                </button>
              </form>
            </header>
            <div className="sudden-death-field" data-beat={beat}>
              <Suspense fallback={null}>
                <Stadium cast={game} onBeat={setBeat} />
              </Suspense>
              <ShootoutBoard name={game.winner.name} beat={beat} />
            </div>
            <footer>
              <div role="status">
                <strong>{pitchCall[beat]}</strong>
                {done && <p>Standings unchanged.</p>}
              </div>
              <form method="dialog">
                <button type="submit" className={finished ? "" : "secondary"}>
                  {done ? "Back to results" : "Skip"}
                </button>
              </form>
            </footer>
          </>
        )}
      </dialog>
    </>
  );
}
