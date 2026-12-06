/**
 * Orthographic globe with a real Northern or Southern Hemisphere route.
 * Relief bitmap: the bundled public-domain NOAA ETOPO1 grid, projected over the Pacific or Indian Ocean.
 */
import { useId } from "react";
import type { JSX } from "react";
import { capeTown, sanFrancisco, sydney, tokyo } from "./guideBearing";
import type { Hemisphere } from "./guideHemisphere";
import northTexture from "./RouteGlobeTexture.webp";
import southTexture from "./RouteGlobeSouth.webp";

type Vector = readonly [x: number, y: number, z: number];
type Projection = { x: number; y: number; depth: number };

const rad = Math.PI / 180;
const viewX = 240;
const viewY = 126;
const radius = 115;
const routeColor = "#a5fbd4";
const aimColor = "#ffbd82";
const textColor = "#fff0db";
const comparisonColor = "#b8cbdb";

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

function routeGeometry(hemisphere: Hemisphere) {
  const south = hemisphere === "south";
  const from = south ? capeTown : sanFrancisco;
  const to = south ? sydney : tokyo;
  const tilt = (south ? -38 : 30) * rad;
  const center = (south ? 85 : 175) * rad;
  function sphere(latitude: number, longitude: number): Vector {
    const phi = latitude * rad;
    const lambda = longitude * rad - center;
    return [Math.cos(phi) * Math.sin(lambda), Math.sin(phi), Math.cos(phi) * Math.cos(lambda)];
  }
  function project([x, y, z]: Vector): Projection {
    return {
      x: viewX + radius * x,
      y: viewY - radius * (y * Math.cos(tilt) - z * Math.sin(tilt)),
      depth: y * Math.sin(tilt) + z * Math.cos(tilt),
    };
  }
  const origin = sphere(from.latitudeDeg, from.longitudeDeg);
  const destination = sphere(to.latitudeDeg, to.longitudeDeg);
  const eastSign = south ? 1 : -1;
  const due: Vector = [
    eastSign * Math.cos(from.longitudeDeg * rad - center),
    0,
    -eastSign * Math.sin(from.longitudeDeg * rad - center),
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
  const straightInWrongDirection = (t: number): Projection =>
    project(
      vectorCombination(origin, due, Math.cos(t * angularDistance), Math.sin(t * angularDistance)),
    );
  const start = project(origin);
  const tangentPoint = greatCircle(0.015);
  return {
    start,
    end: project(destination),
    route: path(greatCircle),
    comparison: path(straightInWrongDirection),
    miss: straightInWrongDirection(1),
    arrowAngle: Math.atan2(tangentPoint.y - start.y, tangentPoint.x - start.x) / rad,
    grid: [
      ...[-60, -30, 0, 30, 60].map((lat) => path((t) => project(sphere(lat, -180 + t * 360)), 180)),
      ...Array.from({ length: 12 }, (_, i) => path((t) => project(sphere(-90 + t * 180, i * 30)))),
    ],
  };
}

const routeCharts = {
  north: {
    geometry: routeGeometry("north"),
    texture: northTexture,
    sea: "PACIFIC OCEAN",
    leftLabel: "Tokyo",
    rightLabel: "San Francisco",
    aim: "Start northwest",
    aimX: 303,
    aimY: 51,
    wrong: "Due west misses",
    wrongLine: "157 180",
    wrongOffset: -7,
    wrongX: 155,
    wrongY: 193,
    wrongAnchor: "end",
  },
  south: {
    geometry: routeGeometry("south"),
    texture: southTexture,
    sea: "INDIAN OCEAN",
    leftLabel: "Cape Town",
    rightLabel: "Sydney",
    aim: "Start southeast",
    aimX: 134,
    aimY: 218,
    wrong: "Due east misses",
    wrongLine: "323 95",
    wrongOffset: 7,
    wrongX: 325,
    wrongY: 88,
    wrongAnchor: "start",
  },
} as const;
const diagramText = {
  paintOrder: "stroke",
  stroke: "#102127",
  strokeWidth: 3,
  strokeLinejoin: "round",
} as const;

export function RouteGlobeArt({
  compare,
  hemisphere,
}: {
  compare: boolean;
  hemisphere: Hemisphere;
}): JSX.Element {
  const haloId = useId();
  const south = hemisphere === "south";
  const chart = routeCharts[hemisphere];
  const { route, start, end, comparison, miss, arrowAngle, grid } = chart.geometry;
  const left = south ? start : end;
  const right = south ? end : start;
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
        href={chart.texture}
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
          {chart.sea}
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
            d={`M ${chart.wrongLine} L ${(miss.x + chart.wrongOffset).toFixed(1)} ${(miss.y + 4).toFixed(1)}`}
            fill="none"
            stroke={comparisonColor}
            strokeOpacity="0.7"
          />
          <text
            x={chart.wrongX}
            y={chart.wrongY}
            textAnchor={chart.wrongAnchor}
            fill={comparisonColor}
            fontSize="17"
            fontWeight="700"
            {...diagramText}
          >
            {chart.wrong}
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
          d={`M 94 113 H ${(left.x - 24).toFixed(1)} L ${(left.x - 8).toFixed(1)} ${left.y.toFixed(1)}`}
        />
        <path d={`M ${(right.x + 7).toFixed(1)} ${(right.y + 3).toFixed(1)} L 352 111 H 456`} />
      </g>
      <g fill={textColor} fontSize="19" fontWeight="750" {...diagramText}>
        <text x="22" y="119">
          {chart.leftLabel}
        </text>
        <text x="457" y="104" textAnchor="end">
          {chart.rightLabel}
        </text>
      </g>
      <text
        x={chart.aimX}
        y={chart.aimY}
        textAnchor="middle"
        fontSize="17"
        fontWeight="800"
        fill={aimColor}
        {...diagramText}
      >
        {chart.aim}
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
