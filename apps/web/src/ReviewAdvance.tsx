/** Mark yourself ready for the next round; once everyone is, a shared countdown moves the room on. */
import { useEffect, useState } from "react";
import type { RoomRoundProps } from "./RoomRound";

function timeLeft(deadline: number): number {
  return Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
}

function Countdown({ deadline }: { deadline: number }): React.JSX.Element {
  const [left, setLeft] = useState(() => timeLeft(deadline));
  useEffect(() => {
    const id = window.setInterval(() => {
      setLeft(timeLeft(deadline));
    }, 100);
    return () => {
      window.clearInterval(id);
    };
  }, [deadline]);
  return (
    <span className="review-countdown" aria-label={`${left.toString()} seconds`}>
      {left}s
    </span>
  );
}
export function ReviewAdvance({
  state,
  me,
  onNextRound,
}: Pick<RoomRoundProps, "state" | "me" | "onNextRound">): React.JSX.Element | null {
  const deadline = state.revealAdvanceAt;
  const next = state.round + 1 === state.rounds ? "Finish game" : "Next round";
  const counter = deadline ? <Countdown key={deadline} deadline={deadline} /> : null;
  const voted = me && state.replayGate?.skip?.includes(me.id);
  if (me?.spectator) return counter;
  if (voted)
    return (
      <span className="review-guest-clock" role="status">
        {deadline ? "Ready" : "Waiting for players"} {counter}
      </span>
    );
  return (
    <button type="button" className="review-next" onClick={onNextRound} aria-label={next}>
      {next} {counter}
    </button>
  );
}
