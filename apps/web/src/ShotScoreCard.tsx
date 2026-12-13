/** A shot's score and miss distance, separate from its flight and technical details. */
import { maximumShotScore, type AimError } from "@gopher/engine";
import { useLayoutEffect, useRef, useState } from "react";
import type { ShotFact } from "./shotFacts";
import "./gameResults.css";

function landedLine(distance: number | null | undefined): string {
  if (distance == null) return "Reached the surface";
  if (distance < 0.4572) return "Bullseye!";
  const short = distance < 1609.344;
  const milesOrYards = distance / (short ? 0.9144 : 1609.344);
  return `Missed by ${milesOrYards.toLocaleString(undefined, {
    maximumFractionDigits: short ? 0 : 1,
  })} ${short ? "yd" : "mi"}`;
}

function missLine(status: string, distance: number | null | undefined): string {
  switch (status) {
    case "landed":
      return landedLine(distance);
    case "underground":
      return "Stopped underground";
    case "escaped":
      return "Escaped Earth’s gravity";
    case "timed-out":
      return "Still in flight when the simulation ended";
    case "no-shot":
      return "No shot this turn";
    default:
      return "Didn’t reach the target";
  }
}

export function RoundDistance({
  status,
  missMeters,
  target,
}: {
  status: string;
  missMeters?: number | null | undefined;
  target: string;
}): React.JSX.Element {
  return (
    <div className="round-distance">
      <strong>{target}</strong>
      <span>{missLine(status, missMeters)}</span>
    </div>
  );
}

export function RoundPoints({
  score,
  longRouteBonus,
  appealBonus,
}: {
  score: number;
  longRouteBonus?: number | undefined;
  appealBonus?: number | undefined;
}): React.JSX.Element {
  return (
    <div className="round-point-total" aria-label="Round points">
      <strong>{score.toLocaleString()}</strong>
      <span>
        {longRouteBonus || appealBonus ? " pts" : ` / ${maximumShotScore.toLocaleString()}`}
      </span>
      {!!appealBonus && <small>+{appealBonus.toLocaleString()} court bonus</small>}
      {!!longRouteBonus && <small>+{longRouteBonus.toLocaleString()} long-way bonus</small>}
    </div>
  );
}

function FactRow({ label, fact }: { label: string; fact: ShotFact }): React.JSX.Element {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {fact.down
          ? [fact.heading, fact.down, fact.miles].filter(Boolean).join(" · ")
          : fact.miles
            ? `${fact.miles} at ${fact.heading}`
            : fact.heading}
      </dd>
    </div>
  );
}

export function ShotFactsRows({
  fired,
  correct,
  shortest = false,
}: {
  fired: ShotFact;
  correct: ShotFact;
  shortest?: boolean;
}): React.JSX.Element {
  const dig = fired.down !== undefined;
  return (
    <dl className="shot-score-facts" aria-label={dig ? "Dig comparison" : undefined}>
      <FactRow label={dig ? "Actual dig" : "You fired"} fact={fired} />
      <FactRow label={dig ? "Ideal dig" : shortest ? "Shortest route" : "Correct"} fact={correct} />
    </dl>
  );
}

function AimErrorRow({ error }: { error: AimError }): React.JSX.Element {
  const percent = error.distancePercent.toLocaleString(undefined, { maximumFractionDigits: 1 });
  const degrees = error.headingDegrees.toLocaleString(undefined, { maximumFractionDigits: 1 });
  const range = error.distancePercent < 0.05 ? "On distance" : `${percent}% ${error.range}`;
  return (
    <p
      className="shot-aim-error"
      aria-label={`Distance: ${range}; heading: ${degrees} degrees off`}
    >
      {range} · {degrees}° off heading
    </p>
  );
}

export function ShotScoreCard({
  score,
  target,
  status,
  missMeters,
  aimError,
  missPercent,
  longRouteBonus,
  fired,
  correct,
}: {
  score: number;
  target: string;
  status: string;
  missMeters?: number | null | undefined;
  aimError?: AimError | undefined;
  missPercent?: number | undefined;
  longRouteBonus?: number | undefined;
  /** What the player fired, and what would have been dead on. */
  fired?: ShotFact | undefined;
  correct?: ShotFact | undefined;
}): React.JSX.Element {
  return (
    <section className="shot-score-card" aria-label="Your shot score">
      <div className="shot-score-context">
        <h3>{target}</h3>
        <p>{missLine(status, missMeters)}</p>
        {missPercent !== undefined && (
          <p className="shot-aim-error">
            {missPercent.toLocaleString(undefined, { maximumFractionDigits: 1 })}% of starting
            distance
          </p>
        )}
        {aimError && <AimErrorRow error={aimError} />}
        {!!longRouteBonus && <p>+{longRouteBonus.toLocaleString()} long-way bonus</p>}
        {fired && correct && (
          <ShotFactsRows fired={fired} correct={correct} shortest={missPercent !== undefined} />
        )}
      </div>
      <div
        className="shot-score-total"
        aria-label={
          longRouteBonus
            ? `${score.toLocaleString()} points total`
            : `${score.toLocaleString()} out of ${maximumShotScore.toLocaleString()} points`
        }
      >
        <strong>{score.toLocaleString()}</strong>
        <span>{longRouteBonus ? " pts" : ` / ${maximumShotScore.toLocaleString()}`}</span>
      </div>
    </section>
  );
}

export function ReviewRoundLabel({
  round,
  count,
}: {
  round: number;
  count: number;
}): React.JSX.Element {
  const slot = useRef<HTMLSpanElement>(null);
  const full = useRef<HTMLSpanElement>(null);
  const [compact, setCompact] = useState(false);
  useLayoutEffect(() => {
    const available = slot.current;
    const label = full.current;
    if (!available || !label) return;
    const fit = () => {
      setCompact(label.getBoundingClientRect().width > available.getBoundingClientRect().width);
    };
    fit();
    const resize = new ResizeObserver(fit);
    resize.observe(available);
    resize.observe(label);
    return () => {
      resize.disconnect();
    };
  }, []);
  return (
    <span className="review-round-count" data-compact={compact || undefined} ref={slot}>
      <span className="review-round-long" ref={full}>
        Round {round + 1} of {count}
      </span>
      <span className="review-round-fraction" aria-hidden="true">
        {round + 1} / {count}
      </span>
    </span>
  );
}
