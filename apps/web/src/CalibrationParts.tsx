/** Small read-only pieces of the landmark wizard: coverage ring, progress, distance and sightings. */
import { emptiestDirection, landmarksForOrder } from "./compassSwing";
import {
  farLandmarkMeters,
  minimumPoints,
  nearLandmarkMeters,
  poseDisagreementDegrees,
  type useCalibrationSession,
} from "./calibrationSession";

type Session = ReturnType<typeof useCalibrationSession>;

const points = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;
const compassWord = (bearing: number): string =>
  points[Math.round((((bearing % 360) + 360) % 360) / 45) % 8] ?? "N";

/** A ring of the directions already covered, with the emptiest stretch to aim for next. */
function Coverage({ session }: { session: Session }): React.JSX.Element {
  const bearings = session.sightings.map(({ trueBearing }) => trueBearing);
  const next = emptiestDirection(bearings);
  const at = (bearing: number, radius: number) => ({
    x: 30 + Math.sin((bearing * Math.PI) / 180) * radius,
    y: 30 - Math.cos((bearing * Math.PI) / 180) * radius,
  });
  return (
    <svg
      className="calibration-coverage"
      viewBox="0 0 60 60"
      role="img"
      aria-label="Directions covered"
    >
      <circle cx="30" cy="30" r="22" fill="none" stroke="#d9e8c466" />
      <text x="30" y="9" textAnchor="middle" fontSize="7" fill="#fff6d8">
        N
      </text>
      {next !== undefined && bearings.length > 0 && (
        <circle
          {...{ cx: at(next, 22).x, cy: at(next, 22).y }}
          r="4"
          fill="none"
          stroke="#ff5fd2"
        />
      )}
      {bearings.map((bearing) => (
        <circle
          key={bearing}
          cx={at(bearing, 22).x}
          cy={at(bearing, 22).y}
          r="2.5"
          fill="#ffd36c"
        />
      ))}
    </svg>
  );
}

export function Progress({ session }: { session: Session }): React.JSX.Element {
  const count = session.sightings.length;
  const next = emptiestDirection(session.sightings.map(({ trueBearing }) => trueBearing));
  const tier = [minimumPoints, landmarksForOrder[1], landmarksForOrder[2]].find(
    (need) => count < need,
  );
  return (
    <div className="calibration-progress">
      <Coverage session={session} />
      <div>
        <progress
          max={minimumPoints}
          value={Math.min(count, minimumPoints)}
          aria-label="Landmarks locked in"
        />
        <span>
          {count.toString()} landmark{count === 1 ? "" : "s"}
          {tier !== undefined && ` · ${tier.toString()}+ is better`}
        </span>
        {next !== undefined && count > 0 && <span>Next: look {compassWord(next)} (pink)</span>}
      </div>
    </div>
  );
}

export function Distance({ meters }: { meters: number | undefined }): React.JSX.Element | null {
  if (meters === undefined) return null;
  const km =
    meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters).toString()} m`;
  const verdict =
    meters >= farLandmarkMeters ? "great" : meters >= nearLandmarkMeters ? "ok" : "too close";
  return <p role="status">{`${km} · ${verdict}`}</p>;
}

export function Sightings({ session }: { session: Session }): React.JSX.Element | null {
  if (session.sightings.length === 0) return null;
  return (
    <ol className="calibration-sightings">
      {session.sightings.map((sighting, index) => (
        <li
          key={`${sighting.point.latitudeDeg.toString()},${sighting.point.longitudeDeg.toString()}`}
        >
          #{index + 1} · {Math.round(sighting.meters)} m
          {sighting.disagreement > poseDisagreementDegrees && " · poses differ"}
          {session.headingFit?.rejected.includes(index) && " · ignored"}
          {sighting.meters < nearLandmarkMeters && " · close"}{" "}
          <button
            type="button"
            className="link"
            onClick={() => {
              session.removeSighting(index);
            }}
          >
            Remove
          </button>
        </li>
      ))}
    </ol>
  );
}
