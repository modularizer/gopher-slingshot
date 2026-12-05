/** A shot's score and miss distance, separate from its flight and technical details. */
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

function FactRow({ label, fact }: { label: string; fact: ShotFact }): React.JSX.Element {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{fact.miles ? `${fact.miles} at ${fact.heading}` : `Dig toward ${fact.heading}`}</dd>
    </div>
  );
}

export function ShotScoreCard({
  score,
  target,
  status,
  missMeters,
  fired,
  correct,
}: {
  score: number;
  target: string;
  status: string;
  missMeters?: number | null | undefined;
  /** What the player fired, and what would have been dead on. */
  fired?: ShotFact | undefined;
  correct?: ShotFact | undefined;
}): React.JSX.Element {
  return (
    <section className="shot-score-card" aria-label="Your shot score">
      <div className="shot-score-context">
        <h3>{target}</h3>
        <p>{missLine(status, missMeters)}</p>
        {fired && correct && (
          <dl className="shot-score-facts">
            <FactRow label="You fired" fact={fired} />
            <FactRow label="Correct" fact={correct} />
          </dl>
        )}
      </div>
      <div
        className="shot-score-total"
        aria-label={`${score.toLocaleString()} out of 5,000 points`}
      >
        <strong>{score.toLocaleString()}</strong>
        <span> / 5,000</span>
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
  return (
    <span className="review-round-label">
      Round {round + 1} of {count}
    </span>
  );
}
