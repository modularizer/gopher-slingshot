/** A small stage control that asks before changing a player's room role. */
import { useEffect, useId, useRef, useState, type RefObject } from "react";
import type { RoomPlayer } from "./room";
import "./roomObserver.css";

export function RoomObserverToggle({
  player,
  onChange,
  canPlay = true,
}: {
  player: RoomPlayer | undefined;
  onChange: (observing: boolean) => void;
  canPlay?: boolean;
}): React.JSX.Element | null {
  const [pending, setPending] = useState<boolean>();
  const dialog = useRef<HTMLDialogElement>(null);
  const observed = player?.watchOnly;
  useEffect(() => {
    if (pending === undefined) return;
    if (pending === observed) {
      setPending(undefined);
      return;
    }
    const timeout = window.setTimeout(() => {
      setPending(undefined);
    }, 2200);
    return () => {
      window.clearTimeout(timeout);
    };
  }, [observed, pending]);
  if (!player) return null;
  const observing = pending ?? player.watchOnly;
  const blocked = observing && !canPlay;
  return (
    <div className="room-observer">
      <button
        type="button"
        className="room-observer-icon"
        aria-label="Observer mode"
        aria-pressed={observing}
        aria-haspopup="dialog"
        title="Observer mode"
        onClick={() => {
          dialog.current?.showModal();
        }}
      >
        <svg viewBox="0 0 24 24" width="23" height="23" fill="none" aria-hidden="true">
          <path
            d="M2.5 11.5h2m15 0h2M9.5 12c1.5-1.6 3.5-1.6 5 0"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
          />
          <circle cx="7" cy="13" r="3.5" stroke="currentColor" strokeWidth="1.65" />
          <circle cx="17" cy="13" r="3.5" stroke="currentColor" strokeWidth="1.65" />
        </svg>
      </button>
      <ObserverDialog
        dialog={dialog}
        observing={observing}
        blocked={blocked}
        onChange={() => {
          dialog.current?.close();
          setPending(!observing);
          onChange(!observing);
        }}
      />
      {player.spectator && !player.watchOnly && (
        <span className="room-observer-status" role="status">
          {canPlay ? "Playing next round" : "Waiting for a character"}
        </span>
      )}
    </div>
  );
}

function ObserverDialog({
  dialog,
  observing,
  blocked,
  onChange,
}: {
  dialog: RefObject<HTMLDialogElement | null>;
  observing: boolean;
  blocked: boolean;
  onChange: () => void;
}) {
  const heading = useId();
  const description = useId();
  const title = observing ? "Switch to player?" : "Watch as an observer?";
  const message = observing
    ? "Choose a gopher and join the game."
    : "Stay in the room and watch without taking shots.";
  return (
    <dialog
      className="room-observer-confirm"
      ref={dialog}
      aria-labelledby={heading}
      aria-describedby={description}
    >
      <h2 id={heading}>{blocked ? "All characters are taken" : title}</h2>
      <p id={description}>
        {blocked ? "You can keep watching until a character opens up." : message}
      </p>
      <form method="dialog">
        <button type="submit" className="secondary" autoFocus>
          {observing ? "Keep watching" : "Keep playing"}
        </button>
        {!blocked && (
          <button type="button" onClick={onChange}>
            {observing ? "Switch to player" : "Observe"}
          </button>
        )}
      </form>
    </dialog>
  );
}
