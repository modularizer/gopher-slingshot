/** An angled aim and a latitude line between the same two points on a spherical Earth. */
import type { JSX } from "react";

const radians = Math.PI / 180;
const center = 240;
const span = 176;
const latitudeScale = span / (30 * Math.cos(45 * radians));
const north = "#8de8bd";
const aim = "#ffc17f";
const cream = "#f8ebd5";
const guide = "#2b4c49";
const subdued = "#a9c3bc";

function mapX(longitude: number): number {
  return center + (longitude * span) / 30;
}

function pathLatitude(longitude: number): number {
  // In a symmetric longitude frame the great circle's plane is z = k * x.
  return Math.atan(Math.cos(longitude * radians) / Math.cos(30 * radians)) / radians;
}

export function GlobeArt({ south }: { south: boolean }): JSX.Element {
  const sign = south ? -1 : 1;
  const base = south ? 86 : 134;
  const mapY = (latitude: number): number => base - sign * (latitude - 45) * latitudeScale;
  const start = mapX(-30);
  const end = mapX(30);
  const route = Array.from({ length: 31 }, (_, index) => {
    const lon = index * 2 - 30;
    return `${index === 0 ? "M" : "L"} ${mapX(lon).toFixed(2)} ${mapY(pathLatitude(lon)).toFixed(2)}`;
  }).join(" ");
  const headingRadians = Math.atan(1 / (Math.sin(45 * radians) * Math.tan(30 * radians)));
  const heading = Math.round(headingRadians / radians);
  const aimEndX = start + Math.sin(headingRadians) * 96;
  const aimLabelY = south ? 155 : 75;

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 480 220"
      width="100%"
      style={{ display: "block" }}
      fontFamily="system-ui, sans-serif"
    >
      <rect x="2" y="2" width="476" height="216" rx="20" fill="#102725" stroke={guide} />
      <g stroke={guide}>
        {[-30, -20, -10, 0, 10, 20, 30].map((longitude) => (
          <path key={longitude} d={`M ${String(mapX(longitude))} 48 V 173`} />
        ))}
        {[62, 86, 110, 134, 158].map((y) => (
          <path key={y} d={`M 29 ${String(y)} H 451`} />
        ))}
      </g>
      <g fill={cream} textAnchor="middle" fontWeight="750" fontSize="15">
        <text x="445" y="28">
          N
        </text>
        <path d="M445 34 L439 45 H443 V56 H447 V45 H451 Z" />
      </g>
      <path
        d={`M ${String(start)} ${String(base)} H ${String(end)}`}
        fill="none"
        stroke={subdued}
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray="5 7"
      />
      <path d={route} fill="none" stroke="#102725" strokeWidth="8" strokeLinecap="round" />
      <path d={route} fill="none" stroke={north} strokeWidth="4" strokeLinecap="round" />
      <g
        transform={`translate(${String(start)} ${String(base)}) rotate(${String(sign * (headingRadians / radians - 90))})`}
      >
        <path d="M5 0 H92" fill="none" stroke="#102725" strokeWidth="7" />
        <path
          d="M5 0 H92 M84 -6 L92 0 L84 6"
          fill="none"
          stroke={aim}
          strokeWidth="3"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </g>
      <text x={aimEndX} y={aimLabelY} fill={aim} fontSize="16" fontWeight="750" textAnchor="middle">
        Aim {south ? 180 - heading : heading}°
      </text>
      <text
        x={center + 24}
        y={mapY(pathLatitude(0)) - sign * (south ? 24 : 11)}
        fill={north}
        fontSize="16"
        fontWeight="750"
        textAnchor="middle"
      >
        Shortest route
      </text>
      <text
        x={center}
        y={base + (south ? -10 : 23)}
        fill={subdued}
        fontSize="15"
        fontWeight="600"
        textAnchor="middle"
      >
        Due east along 45°{south ? "S" : "N"}
      </text>
      <g stroke={cream} strokeWidth="2.5">
        <circle cx={start} cy={base} r="6.5" fill={cream} />
        <circle cx={end} cy={base} r="9" fill="#102725" />
        <circle cx={end} cy={base} r="3" fill={cream} />
      </g>
      <g fill={cream} fontSize="16" fontWeight="750">
        <text x={start} y={base + (south ? -15 : 28)} textAnchor="start">
          Launch
        </text>
        <text x={end} y={base + (south ? -15 : 28)} textAnchor="end">
          Target
        </text>
      </g>
      <text x={center} y="198" fill={subdued} fontSize="14" textAnchor="middle">
        60° apart in longitude
      </text>
    </svg>
  );
}
