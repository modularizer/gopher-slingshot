/** Compact room-role switch, with current-round status separate from next-round intent. */
import { useEffect, useState } from "react";
import type { RoomPlayer } from "./room";
import "./roomObserver.css";

export function RoomObserverToggle({
  player,
  onChange,
  gameplay = false,
}: {
  player: RoomPlayer | undefined;
  onChange: (observing: boolean) => void;
  gameplay?: boolean;
}): React.JSX.Element | null {
  const [pending, setPending] = useState<boolean | undefined>(undefined);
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
  return (
    <div className="room-observer">
      {gameplay ? (
        <button
          type="button"
          className="secondary"
          aria-pressed={pending ?? player.watchOnly}
          onClick={() => {
            const observing = !(pending ?? player.watchOnly);
            setPending(observing);
            onChange(observing);
          }}
        >
          Observer
        </button>
      ) : (
        <label>
          <input
            type="checkbox"
            checked={pending ?? player.watchOnly}
            onChange={(event) => {
              const observing = event.currentTarget.checked;
              setPending(observing);
              onChange(observing);
            }}
          />
          Observer
        </label>
      )}
      {player.spectator && !player.watchOnly && <small role="status">Playing next round</small>}
    </div>
  );
}
