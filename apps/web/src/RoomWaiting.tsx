/** Waiting screen: who has launched, plus the delayed, untimed-rounds-only continue. */
import { useEffect, useState } from "react";
import type { RoomState } from "./room";
import { canContinueEarly, continueDelayMs } from "./roomTurn";
import type { RoomRoundProps } from "./RoomRound";

export function WaitingRoster({ state }: { state: RoomState }): React.JSX.Element {
  const active = state.players.filter((player) => !player.spectator);
  return (
    <ul className="room-launch-status" aria-label="Launch status" aria-live="polite">
      {active.map((player) => (
        <li key={player.id} data-launched={player.submitted}>
          {player.submitted ? "🚀" : "⏳"} {player.name} —{" "}
          {player.submitted ? "launched" : "aiming"}
        </li>
      ))}
    </ul>
  );
}

/** Re-renders once the delay after the first launch has passed. */
function useContinueReady(state: RoomState): boolean {
  const [, tick] = useState(0);
  const first = state.firstShotAt;
  useEffect(() => {
    if (first == null || state.turnEndsAt) return;
    const wait = first + continueDelayMs - Date.now();
    if (wait <= 0) return;
    const alarm = window.setTimeout(() => {
      tick((value) => value + 1);
    }, wait);
    return () => {
      window.clearTimeout(alarm);
    };
  }, [first, state.turnEndsAt]);
  return canContinueEarly(state, Date.now());
}

export function ContinueEarly({
  state,
  onReveal,
}: Pick<RoomRoundProps, "state" | "onReveal">): React.JSX.Element | null {
  const ready = useContinueReady(state);
  if (!ready) return null;
  return (
    <button type="button" className="secondary" onClick={onReveal}>
      Continue without waiting. Missing shots score zero.
    </button>
  );
}
