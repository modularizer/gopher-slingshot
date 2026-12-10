/** Orthographic compass and pitch comparisons when a 3D aiming camera is unavailable. */
import type { ReactNode } from "react";
import { groundTrackMeters, type GeoPoint, type PhysicalResult } from "@gopher/engine";
import { displayRange } from "./rangeIntent";
import type { IdealLaunch } from "./useIdealLaunch";
import type { ShotCommand } from "./room";
import { digFacts, headingLabel, idealDigDirection, type ShotFact } from "./shotFacts";
import "./digBeamComparison.css";

const rad = Math.PI / 180;
const compass = { x: 90, y: 92, radius: 51 };
const profileX = 219;
const profileRadius = 100;
const face = [
  ["N", 90, 31],
  ["E", 152, 96],
  ["S", 90, 158],
  ["W", 28, 96],
] as const;

function AimRay({
  x,
  y,
  dx,
  dy,
  ideal = false,
}: {
  x: number;
  y: number;
  dx: number;
  dy: number;
  ideal?: boolean;
}): React.JSX.Element {
  const heading = Math.atan2(dy, dx) / rad;
  return (
    <g className={ideal ? "dig-ray is-ideal" : "dig-ray"}>
      <line x1={x} y1={y} x2={x + dx} y2={y + dy} />
      <path
        transform={`translate(${(x + dx).toFixed(2)} ${(y + dy).toFixed(2)}) rotate(${heading.toFixed(2)})`}
        d="M -6,-4 L 0,0 -6,4"
      />
    </g>
  );
}

function CompassRay({ bearing, ideal }: { bearing: number; ideal?: boolean }): React.JSX.Element {
  return (
    <AimRay
      x={compass.x}
      y={compass.y}
      dx={compass.radius * Math.sin(bearing * rad)}
      dy={-compass.radius * Math.cos(bearing * rad)}
      ideal={ideal ?? false}
    />
  );
}

function ProfileRay({
  elevation,
  ideal,
  y,
}: {
  y: number;
  elevation: number;
  ideal?: boolean;
}): React.JSX.Element {
  return (
    <AimRay
      x={profileX}
      y={y}
      dx={profileRadius * Math.cos(elevation * rad)}
      dy={-profileRadius * Math.sin(elevation * rad)}
      ideal={ideal ?? false}
    />
  );
}

function BeamKey({
  label,
  fact,
  ideal = false,
  details,
}: {
  details?: string | undefined;
  label: string;
  fact: ShotFact;
  ideal?: boolean;
}) {
  const subtitle = [fact.miles, details].filter(Boolean).join(" · ");
  return (
    <div className={ideal ? "dig-key-item is-ideal" : "dig-key-item"}>
      <dt>
        <i aria-hidden="true" />
        {label}
      </dt>
      <dd>
        <strong>
          {fact.heading} · {fact.down}
        </strong>
        {subtitle && <small>{subtitle}</small>}
      </dd>
    </div>
  );
}

const up = (elevation: number): string => `${elevation.toFixed(1)}° up`;

const digCopy = {
  mode: "dig",
  label: "Dig beam comparison",
  title: "Dig aim",
  actual: "Actual dig",
  ideal: "Ideal dig",
};
const launchCopy = {
  mode: "launch",
  label: "Launch beam comparison",
  title: "Launch aim",
  actual: "Your launch",
  ideal: "Ideal launch",
};

function comparisonAngles(raw: PhysicalResult, target: GeoPoint, flight: IdealLaunch | undefined) {
  if (raw.mode === "tunnel") {
    const chord = idealDigDirection(raw.start, target);
    return { bestHeading: chord.azimuthDeg, bestElevation: chord.elevationDeg };
  }
  return { bestHeading: flight?.heading, bestElevation: flight?.elevation };
}

export function DigBeamComparison({
  launch,
  origin,
  target,
  raw,
  idealLaunch,
  scene,
  control,
}: {
  launch: ShotCommand;
  origin: GeoPoint;
  target: GeoPoint;
  raw: PhysicalResult;
  idealLaunch?: IdealLaunch | undefined;
  scene?: ReactNode;
  control?: ReactNode;
}): React.JSX.Element {
  const dig = raw.mode === "tunnel";
  const copy = dig ? digCopy : launchCopy;
  const { bestHeading, bestElevation } = comparisonAngles(raw, target, idealLaunch);
  const facts = dig ? digFacts(launch, origin, target, raw) : launchFacts(launch, raw, idealLaunch);

  return (
    <figure className="dig-beam-comparison" data-mode={copy.mode} aria-label={copy.label}>
      <figcaption>
        {copy.title}
        {control}
      </figcaption>
      {scene}
      <AimDiagram
        dig={dig}
        launch={launch}
        bestHeading={bestHeading}
        bestElevation={bestElevation}
      />
      <dl className="dig-beam-key">
        <BeamKey label={copy.actual} fact={facts.fired} />
        <BeamKey
          label={copy.ideal}
          fact={facts.correct}
          details={idealLaunch?.alternateLauncher}
          ideal
        />
      </dl>
    </figure>
  );
}

function launchFacts(launch: ShotCommand, raw: PhysicalResult, ideal: IdealLaunch | undefined) {
  const elevation = ideal?.elevation;
  const loft = elevation === undefined ? "Loft unavailable" : up(elevation);
  return {
    fired: {
      heading:
        Math.abs(launch.elevationDeg) >= 89.95 ? "Straight up" : headingLabel(launch.azimuthDeg, 1),
      down: up(launch.elevationDeg),
      miles: raw.impact ? displayRange(groundTrackMeters(raw.trajectory)) : undefined,
    },
    correct: {
      heading: ideal ? headingLabel(ideal.heading, 1) : "Unavailable",
      down: ideal?.pending ? "Solving…" : loft,
      miles: ideal ? displayRange(ideal.meters) : undefined,
    },
  };
}

function AimDiagram({
  dig,
  launch,
  bestHeading,
  bestElevation,
}: {
  dig: boolean;
  launch: ShotCommand;
  bestHeading: number | undefined;
  bestElevation: number | undefined;
}): React.JSX.Element {
  const profileY = dig ? 65 : 145;
  return (
    <svg className="dig-diagram" viewBox="0 0 370 178" aria-hidden="true">
      <rect className="dig-view-tile" width="174" height="177" rx="12" />
      <rect className="dig-view-tile" x="182" width="188" height="177" rx="12" />
      <text className="dig-view-title" x="90" y="18">
        Compass
      </text>
      <text className="dig-view-title" x="276" y="18">
        {dig ? "Downward angle" : "Launch angle"}
      </text>
      <circle className="dig-guide" cx={compass.x} cy={compass.y} r="43" />
      <circle className="dig-guide faint" cx={compass.x} cy={compass.y} r="24" />
      <path className="dig-guide" d="M 45,92 H 135 M 90,47 V 137" />
      {face.map(([label, x, y]) => (
        <text key={label} className="dig-guide-label" x={x} y={y}>
          {label}
        </text>
      ))}
      {Math.abs(launch.elevationDeg) < 89.95 && <CompassRay bearing={launch.azimuthDeg} />}
      {bestHeading !== undefined && Math.abs(bestElevation ?? 0) < 89.95 && (
        <CompassRay bearing={bestHeading} ideal />
      )}
      <circle className="dig-pivot" cx={compass.x} cy={compass.y} r="3" />
      <ProfileGuides dig={dig} y={profileY} />
      <ProfileRay y={profileY} elevation={launch.elevationDeg} />
      {bestElevation !== undefined && <ProfileRay y={profileY} elevation={bestElevation} ideal />}
      <circle className="dig-pivot" cx={profileX} cy={profileY} r="3" />
    </svg>
  );
}

function ProfileGuides({ dig, y }: { dig: boolean; y: number }): React.JSX.Element {
  return (
    <>
      {dig && (
        <path
          className="dig-soil"
          d="M 187,65 H 365 V 163 Q 365,172 356,172 H 196 Q 187,172 187,163 Z"
        />
      )}
      <path
        className="dig-guide"
        d={dig ? "M 189,65 H 361 M 219,65 V 164" : "M 189,145 H 361 M 219,145 V 45"}
      />
      <path
        className="dig-guide faint"
        d={
          dig
            ? "M 269,65 A 50,50 0 0 1 219,115 M 294,65 A 75,75 0 0 1 219,140"
            : "M 269,145 A 50,50 0 0 0 219,95 M 294,145 A 75,75 0 0 0 219,70"
        }
      />
      <text className="dig-guide-label" x="342" y={y - 8}>
        0°
      </text>
      <text className="dig-guide-label" x="204" y={dig ? 156 : 53}>
        90°
      </text>
    </>
  );
}
