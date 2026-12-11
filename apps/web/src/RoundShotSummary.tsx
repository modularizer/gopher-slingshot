/** Plain-text shot values stay available beside the globe, without opening the replay. */
import type { GeoPoint, PhysicalResult } from "@gopher/engine";
import { aimComparisonFacts, type ShotFact } from "./shotFacts";
import type { ShotCommand } from "./room";
import type { IdealLaunch } from "./useIdealLaunch";

function RoundShotSummary({
  mode,
  fired,
  correct,
}: {
  mode: PhysicalResult["mode"];
  fired: ShotFact;
  correct: ShotFact;
}): React.JSX.Element {
  return (
    <dl
      className="round-shot-summary"
      aria-label={mode === "tunnel" ? "Your dig compared" : "Your launch compared"}
    >
      {(
        [
          ["You fired", fired],
          ["Correct shot", correct],
        ] as const
      ).map(([label, fact]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            <span>{fact.heading}</span>
            {fact.down && <span>{fact.down}</span>}
            <strong>{fact.miles ?? "No distance"}</strong>
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function roundShotSummary(
  launch: ShotCommand | undefined,
  raw: PhysicalResult | undefined,
  origin: GeoPoint,
  target: GeoPoint,
  ideal: IdealLaunch | undefined,
): React.JSX.Element | undefined {
  if (!launch || !raw) return undefined;
  return (
    <RoundShotSummary mode={raw.mode} {...aimComparisonFacts(launch, origin, target, raw, ideal)} />
  );
}

export function reviewedLaunch(raw: PhysicalResult | undefined, launch: ShotCommand | undefined) {
  return raw && raw.status !== "no-shot" ? launch : undefined;
}
