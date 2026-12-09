/** Orthographic views of the actual and ideal local dig rays, without another WebGL context. */
import type { ReactNode } from "react";
import type { GeoPoint, PhysicalResult } from "@gopher/engine";
import type { ShotCommand } from "./room";
import { digFacts, idealDigDirection, type ShotFact } from "./shotFacts";
import "./digBeamComparison.css";

const rad = Math.PI / 180;
const compass = { x: 90, y: 92, radius: 51 };
const profile = { x: 219, y: 65, radius: 100 };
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
}: {
  elevation: number;
  ideal?: boolean;
}): React.JSX.Element {
  return (
    <AimRay
      x={profile.x}
      y={profile.y}
      dx={profile.radius * Math.cos(elevation * rad)}
      dy={-profile.radius * Math.sin(elevation * rad)}
      ideal={ideal ?? false}
    />
  );
}

function BeamKey({
  label,
  fact,
  ideal = false,
}: {
  label: string;
  fact: ShotFact;
  ideal?: boolean;
}) {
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
        {fact.miles && <small>{fact.miles}</small>}
      </dd>
    </div>
  );
}

export function DigBeamComparison({
  launch,
  origin,
  target,
  raw,
  scene,
  control,
}: {
  launch: ShotCommand;
  origin: GeoPoint;
  target: GeoPoint;
  raw: PhysicalResult;
  scene?: ReactNode;
  control?: ReactNode;
}): React.JSX.Element {
  const facts = digFacts(launch, origin, target, raw);
  const ideal = idealDigDirection(raw.start, target);
  return (
    <figure className="dig-beam-comparison" aria-label="Dig beam comparison">
      <figcaption>Dig aim{control}</figcaption>
      {scene}
      <svg className="dig-diagram" viewBox="0 0 370 178" aria-hidden="true">
        <rect className="dig-view-tile" width="174" height="177" rx="12" />
        <rect className="dig-view-tile" x="182" width="188" height="177" rx="12" />
        <text className="dig-view-title" x="90" y="18">
          Compass
        </text>
        <text className="dig-view-title" x="276" y="18">
          Downward angle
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
        {Math.abs(ideal.elevationDeg) < 89.95 && <CompassRay bearing={ideal.azimuthDeg} ideal />}
        <circle className="dig-pivot" cx={compass.x} cy={compass.y} r="3" />
        <path
          className="dig-soil"
          d="M 187,65 H 365 V 163 Q 365,172 356,172 H 196 Q 187,172 187,163 Z"
        />
        <path className="dig-guide" d="M 189,65 H 361 M 219,65 V 164" />
        <path
          className="dig-guide faint"
          d="M 269,65 A 50,50 0 0 1 219,115 M 294,65 A 75,75 0 0 1 219,140"
        />
        <text className="dig-guide-label" x="342" y="57">
          0°
        </text>
        <text className="dig-guide-label" x="204" y="156">
          90°
        </text>
        <ProfileRay elevation={launch.elevationDeg} />
        <ProfileRay elevation={ideal.elevationDeg} ideal />
        <circle className="dig-pivot" cx={profile.x} cy={profile.y} r="3" />
      </svg>
      <dl className="dig-beam-key">
        <BeamKey label="Actual dig" fact={facts.fired} />
        <BeamKey label="Ideal dig" fact={facts.correct} ideal />
      </dl>
    </figure>
  );
}
