/** Edge-to-edge turn bar. Only the left edge stays when time runs out. */
import { useEffect, useState } from "react";
import { remainingTurnMs, type TurnLimit } from "./turnTiming";
import "./turnCountdown.css";

interface Props {
  deadline: number | null | undefined;
  seconds: TurnLimit | undefined;
}

function ActiveCountdown({
  deadline,
  seconds,
}: {
  deadline: number;
  seconds: TurnLimit;
}): React.JSX.Element {
  const [remaining, setRemaining] = useState(() => remainingTurnMs(deadline, seconds, Date.now()));
  useEffect(() => {
    const timer = window.setInterval(() => {
      const value = remainingTurnMs(deadline, seconds, Date.now());
      setRemaining(value);
      if (value === 0) window.clearInterval(timer);
    }, 100);
    return () => {
      window.clearInterval(timer);
    };
  }, [deadline, seconds]);
  const rounded = Math.ceil(remaining / 1000);
  return (
    <div
      className="turn-countdown"
      role="progressbar"
      aria-label="Turn time remaining"
      aria-valuemin={0}
      aria-valuemax={seconds}
      aria-valuenow={rounded}
      aria-valuetext={`${rounded.toString()} seconds remaining`}
      data-urgency={rounded <= 5 ? "critical" : rounded <= 10 ? "low" : "normal"}
      data-remaining={rounded}
    >
      <span
        className="turn-countdown-fill"
        style={{
          transform: `scaleX(${(remaining / (seconds * 1000)).toString()})`,
        }}
      />
    </div>
  );
}

export function TurnCountdown({ deadline, seconds }: Props): React.JSX.Element | null {
  return deadline && seconds ? (
    <ActiveCountdown key={deadline} deadline={deadline} seconds={seconds} />
  ) : null;
}
