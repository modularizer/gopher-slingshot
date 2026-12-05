/**
 * Pacific orthographic globe showing why the heading to Tokyo is northwest of San Francisco.
 * Relief bitmap: the bundled public-domain NOAA ETOPO1 grid, projected from 30° N, 175° E.
 */
import { useId } from "react";
import type { JSX } from "react";
import { sanFrancisco, tokyo, tokyoHeading } from "./guideBearing";
import textureUrl from "./RouteGlobeTexture.webp";

type Vector = readonly [x: number, y: number, z: number];
type Projection = { x: number; y: number; depth: number };

const rad = Math.PI / 180;
const viewLatitude = 30 * rad;
const viewLongitude = 175 * rad;
const viewX = 240;
const viewY = 126;
const radius = 115;
const routeColor = "#a5fbd4";
const aimColor = "#ffbd82";
const textColor = "#fff0db";
const comparisonColor = "#b8cbdb";

function sphere(latitude: number, longitude: number): Vector {
  const phi = latitude * rad;
  const lambda = longitude * rad - viewLongitude;
  return [Math.cos(phi) * Math.sin(lambda), Math.sin(phi), Math.cos(phi) * Math.cos(lambda)];
}

function project([x, y, z]: Vector): Projection {
  return {
    x: viewX + radius * x,
    y: viewY - radius * (y * Math.cos(viewLatitude) - z * Math.sin(viewLatitude)),
    depth: y * Math.sin(viewLatitude) + z * Math.cos(viewLatitude),
  };
}

function vectorCombination(a: Vector, b: Vector, scaleA: number, scaleB: number): Vector {
  return [
    a[0] * scaleA + b[0] * scaleB,
    a[1] * scaleA + b[1] * scaleB,
    a[2] * scaleA + b[2] * scaleB,
  ];
}

function path(projectAt: (t: number) => Projection, steps = 80): string {
  let visible = false;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const point = projectAt(i / steps);
    const command = visible ? "L" : "M";
    visible = point.depth >= 0;
    return visible ? `${command}${point.x.toFixed(1)} ${point.y.toFixed(1)}` : "";
  }).join(" ");
}

const origin = sphere(sanFrancisco.latitudeDeg, sanFrancisco.longitudeDeg);
const destination = sphere(tokyo.latitudeDeg, tokyo.longitudeDeg);
const west: Vector = [
  -Math.cos(sanFrancisco.longitudeDeg * rad - viewLongitude),
  0,
  Math.sin(sanFrancisco.longitudeDeg * rad - viewLongitude),
];
const angularDistance = Math.acos(
  origin[0] * destination[0] + origin[1] * destination[1] + origin[2] * destination[2],
);
const distanceSine = Math.sin(angularDistance);
const greatCircle = (t: number): Projection =>
  project(
    vectorCombination(
      origin,
      destination,
      Math.sin((1 - t) * angularDistance) / distanceSine,
      Math.sin(t * angularDistance) / distanceSine,
    ),
  );
const westCircle = (t: number): Projection =>
  project(
    vectorCombination(origin, west, Math.cos(t * angularDistance), Math.sin(t * angularDistance)),
  );
const route = path(greatCircle);
const comparison = path(westCircle);
const miss = westCircle(1);
const start = project(origin);
const end = project(destination);
const grid = [
  ...[-60, -30, 0, 30, 60].map((lat) => path((t) => project(sphere(lat, -180 + t * 360)), 180)),
  ...Array.from({ length: 12 }, (_, i) => path((t) => project(sphere(-90 + t * 180, i * 30)))),
];
const tangentPoint = greatCircle(0.015);
const arrowAngle = Math.atan2(tangentPoint.y - start.y, tangentPoint.x - start.x) / rad;
const diagramText = {
  paintOrder: "stroke",
  stroke: "#102127",
  strokeWidth: 3,
  strokeLinejoin: "round",
} as const;

export function RouteGlobeArt({ compare }: { compare: boolean }): JSX.Element {
  const haloId = useId();
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 480 252"
      width="100%"
      fontFamily="system-ui, sans-serif"
      style={{ display: "block" }}
    >
      <defs>
        <radialGradient id={haloId}>
          <stop stopColor="#2d7983" stopOpacity="0.32" offset="0.65" />
          <stop stopColor="#102930" stopOpacity="0" offset="1" />
        </radialGradient>
      </defs>
      <rect x="1" y="1" width="478" height="250" rx="22" fill="#0d1d23" stroke="#345354" />
      <ellipse cx={viewX} cy={viewY} rx="218" ry="124" fill={`url(#${haloId})`} />
      <circle
        cx={viewX}
        cy={viewY}
        r={radius + 4}
        fill="none"
        stroke="#63b5b8"
        strokeOpacity="0.27"
      />
      <circle cx={viewX} cy={viewY} r={radius} fill="#21515c" />
      <image
        href={textureUrl}
        x={viewX - radius}
        y={viewY - radius}
        width={radius * 2}
        height={radius * 2}
      />
      <g fill="none" stroke="#cbe5df" strokeOpacity="0.23" strokeWidth="0.75">
        {grid.map((line) => (
          <path key={line} d={line} />
        ))}
      </g>
      <g fill="#d5edef" textAnchor="middle" fontWeight="650" letterSpacing="2" fontSize="10">
        <text x="257" y="182" opacity="0.85" {...diagramText}>
          PACIFIC OCEAN
        </text>
      </g>
      {compare && (
        <g>
          <path d={comparison} fill="none" stroke="#112630" strokeWidth="4.5" />
          <path
            d={comparison}
            fill="none"
            stroke={comparisonColor}
            strokeWidth="2.1"
            strokeDasharray="4 5"
            strokeLinecap="round"
          />
          <path
            d="M-4 -4 L4 4 M4 -4 L-4 4"
            transform={`translate(${miss.x.toFixed(1)} ${miss.y.toFixed(1)})`}
            fill="none"
            stroke={comparisonColor}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d={`M 157 180 L ${(miss.x - 7).toFixed(1)} ${(miss.y + 4).toFixed(1)}`}
            fill="none"
            stroke={comparisonColor}
            strokeOpacity="0.7"
          />
          <text
            x="155"
            y="193"
            textAnchor="end"
            fill={comparisonColor}
            fontSize="17"
            fontWeight="700"
            {...diagramText}
          >
            Due west misses
          </text>
        </g>
      )}
      <path d={route} fill="none" stroke="#142a26" strokeWidth="7" strokeLinecap="round" />
      <path d={route} fill="none" stroke={routeColor} strokeWidth="3.3" strokeLinecap="round" />
      <g
        transform={`translate(${start.x.toFixed(1)} ${start.y.toFixed(1)}) rotate(${arrowAngle.toFixed(1)})`}
      >
        <path
          d="M3 0 H48 M40 -5 L48 0 L40 5"
          fill="none"
          stroke="#2b2624"
          strokeWidth="6.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <path
          d="M3 0 H48 M40 -5 L48 0 L40 5"
          fill="none"
          stroke={aimColor}
          strokeWidth="3"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </g>
      <circle cx={end.x} cy={end.y} r="6" fill="#162f2c" stroke={routeColor} strokeWidth="2.5" />
      <circle cx={end.x} cy={end.y} r="2" fill={routeColor} />
      <circle
        cx={start.x}
        cy={start.y}
        r="4.8"
        fill={textColor}
        stroke="#2e3030"
        strokeWidth="1.5"
      />
      <g fill="none" stroke={textColor} strokeOpacity="0.65">
        <path
          d={`M 94 113 H ${(end.x - 24).toFixed(1)} L ${(end.x - 8).toFixed(1)} ${end.y.toFixed(1)}`}
        />
        <path d={`M ${(start.x + 7).toFixed(1)} ${(start.y + 3).toFixed(1)} L 352 111 H 456`} />
      </g>
      <g fill={textColor} fontSize="19" fontWeight="750" {...diagramText}>
        <text x="22" y="119">
          Tokyo
        </text>
        <text x="457" y="104" textAnchor="end">
          San Francisco
        </text>
      </g>
      <text
        x="303"
        y="51"
        textAnchor="middle"
        fontSize="17"
        fontWeight="800"
        fill={aimColor}
        {...diagramText}
      >
        Aim {tokyoHeading}° NW
      </text>
      <g fill={textColor} textAnchor="middle" fontWeight="750" fontSize="14">
        <text x="427" y="30">
          N
        </text>
        <path d="M427 35 L422 44 H425 V51 H429 V44 H432 Z" />
      </g>
    </svg>
  );
}
