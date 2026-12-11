/** Visual countdown for any action that also happens without a tap. */
import { useEffect, useState, type CSSProperties } from "react";
import "./advanceCountdown.css";

interface CountdownTiming {
  deadline?: number | null | undefined;
  remainingMs?: number | null | undefined;
  durationMs?: number | undefined;
}

export function countdownDisplay(remainingMs: number, durationMs: number) {
  return {
    seconds: Math.ceil(Math.max(0, remainingMs) / 1000),
    fraction: Math.min(1, Math.max(0, remainingMs / Math.max(durationMs, 1))),
  };
}

function useCountdown({ deadline, remainingMs, durationMs }: CountdownTiming) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (deadline == null || remainingMs != null) return;
    const tick = () => {
      setNow(Date.now());
    };
    tick();
    const interval = window.setInterval(tick, 100);
    return () => {
      window.clearInterval(interval);
    };
  }, [deadline, remainingMs]);
  const remaining = remainingMs ?? (deadline != null ? deadline - now : null);
  return remaining === null ? null : countdownDisplay(remaining, durationMs ?? remaining);
}

function CountdownSeconds({ seconds }: { seconds: number }): React.JSX.Element {
  return (
    <span className="advance-countdown-seconds" aria-hidden="true">
      {seconds}s
    </span>
  );
}

export function AdvanceCountdownStatus(
  timing: CountdownTiming & { label?: string | undefined },
): React.JSX.Element | null {
  const value = useCountdown(timing);
  if (!value && !timing.label) return null;
  return (
    <span
      className="advance-countdown-status"
      aria-label={
        value ? [timing.label, secondsLabel(value.seconds)].filter(Boolean).join(", ") : undefined
      }
    >
      {timing.label}
      {value && <CountdownSeconds seconds={value.seconds} />}
    </span>
  );
}

function secondsLabel(seconds: number): string {
  return seconds.toString() + (seconds === 1 ? " second" : " seconds");
}

export function AdvanceCountdownButton({
  className,
  label,
  ariaLabel,
  onClick,
  disabled,
  ...timing
}: CountdownTiming & {
  className?: string | undefined;
  label: string;
  ariaLabel?: string | undefined;
  onClick: () => void;
  disabled?: boolean | undefined;
}): React.JSX.Element {
  const value = useCountdown(timing);
  return (
    <button
      className={["advance-countdown", className].filter(Boolean).join(" ")}
      type="button"
      aria-label={ariaLabel ?? label}
      aria-description={
        value ? "Advances automatically in " + secondsLabel(value.seconds) : undefined
      }
      onClick={onClick}
      disabled={disabled}
    >
      <span>{label}</span>
      {value && (
        <>
          <CountdownSeconds seconds={value.seconds} />
          <span
            className="advance-countdown-bar"
            aria-hidden="true"
            style={{ "--advance-remaining": value.fraction } as CSSProperties}
          />
        </>
      )}
    </button>
  );
}
