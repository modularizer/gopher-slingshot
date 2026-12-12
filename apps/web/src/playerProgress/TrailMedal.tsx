/** Custom enamel icon artwork for the trophy collection and the gopher's trail. */
import { useId } from "react";
import { extraChallenge, medalStrokes, type ExtraChallengeId } from "./achievementExtras";
import type { AchievementId } from "./achievements";
import type { RewardId } from "./rewards";

type Icon = RewardId | AchievementId | "compass";
const art: Record<
  Exclude<Icon, ExtraChallengeId>,
  { light: string; base: string; path: string }
> = {
  "trail-pin": {
    light: "#81f6b1",
    base: "#176a66",
    path: "M16 41l13-18 7 9 6-12 12 21H16z M25 43l12-4 7 4-12 7",
  },
  "veteran-watch": {
    light: "#8be9ff",
    base: "#254ca9",
    path: "M28 17h13v6 M35 20v7 M47 25l4-4 M48 26a16 16 0 1 1-22 0 16 16 0 0 1 22 0z M35 29v10l8-3",
  },
  "distance-crown": {
    light: "#ffe09a",
    base: "#b6622d",
    path: "M18 29l9 7 8-13 8 13 9-7-4 15H22z M24 49h22 M35 22v-5 M32 19h6",
  },
  "jade-circlet": {
    light: "#bbadff",
    base: "#5942ad",
    path: "M35 17l15 16-15 18-15-18z M20 33h30 M29 33l6 18 6-18-6-16z",
  },
  "wayfinder-sash": {
    light: "#ffa8de",
    base: "#9f427d",
    path: "M23 20h12v28H23z M35 28l12-8v27l-12 8z M23 21l-7 4v28l7-4 M47 20l7 3v26l-7-2",
  },
  quiz: {
    light: "#ffcf80",
    base: "#a65538",
    path: "M21 25q2-10 15-10t14 10c0 8-12 9-14 18m0 9h.2",
  },
  "quiz-five": {
    light: "#f9a3d0",
    base: "#8f4659",
    path: "M19 21h31v31H19z M39 21v12l-4-3-4 3V21 M23 15h22 M26 41h17 M26 46h12",
  },
  passport: {
    light: "#a5f5bc",
    base: "#32775c",
    path: "M19 18h30v33H19z M35 26a9 9 0 1 0 0 18 9 9 0 1 0 0-18z M26 35h18 M35 26q-7 9 0 18 7-9 0-18",
  },
  both: {
    light: "#a6e7fa",
    base: "#366c92",
    path: "M24 44V19m-6 6 6-6 6 6 M46 26v25m-6-6 6 6 6-6 M16 35h38",
  },
  crew: {
    light: "#ffe9ac",
    base: "#8a6840",
    path: "M28 32a7 7 0 1 0 0-14 7 7 0 1 0 0 14z M17 51v-7q0-9 11-9t11 9v7z M43 20q10-1 10 7t-10 6m3 3q9 2 9 9v6h-9",
  },
  radio: {
    light: "#cfc1ff",
    base: "#675589",
    path: "M28 29a7 7 0 0 1 14 0v10a7 7 0 0 1-14 0z M23 36v3a12 12 0 0 0 24 0v-3 M35 51v6m-6 0h12 M18 25l-4-4 M52 25l4-4",
  },
  precision: {
    light: "#ffa5a1",
    base: "#9e484e",
    path: "M46 31a15 15 0 1 1-10-10 M40 35a8 8 0 1 1-5-5 M35 36l16-16m-7 0h7v7",
  },
  bullseye: {
    light: "#ffeb9d",
    base: "#9e6252",
    path: "M35 18a17 17 0 1 0 0 34 17 17 0 0 0 0-34z M35 25a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M35 31v8m-4-4h8",
  },
  compass: {
    light: "#ffdb8b",
    base: "#ad5d29",
    path: "M35 17l4 13 14 5-14 4-4 14-4-14-14-4 14-5z M35 30v10 M30 35h10",
  },
};

export function TrailMedal({
  icon,
  className,
  earned = true,
  showLock = true,
}: {
  icon: Icon;
  className?: string;
  earned?: boolean;
  showLock?: boolean;
}) {
  const id = useId();
  const challenge = extraChallenge(icon);
  const a = challenge
    ? { light: challenge[7], base: "#365d53", path: medalStrokes[challenge[6]] }
    : art[icon as Exclude<Icon, ExtraChallengeId>];
  return (
    <svg viewBox="0 0 70 70" className={className} aria-hidden="true" data-earned={earned}>
      <defs>
        <linearGradient id={id + "border"} x1="0" y1="0" x2="0.85" y2="1">
          <stop stopColor="#fff3c8" />
          <stop offset=".44" stopColor={a.light} />
          <stop offset="1" stopColor={a.base} />
        </linearGradient>
        <linearGradient id={id + "field"} x1="0" y1="0" x2="0.7" y2="1">
          <stop stopColor={a.base} />
          <stop offset="1" stopColor="#11182e" />
        </linearGradient>
      </defs>
      <path
        d="M35 4l23 12 7 23-15 21-15 6-15-6L5 39l7-23z"
        fill="#070c1d"
        stroke={a.base}
        strokeWidth="2"
      />
      <path
        d="M35 4l23 12 7 23-15 18-15 7-15-7L5 39l7-23z"
        fill={"url(#" + id + "field)"}
        stroke={"url(#" + id + "border)"}
        strokeWidth="3"
      />
      <path
        d="M35 10l19 10 6 17-12 16-13 6-13-6-12-16 6-17z"
        fill="none"
        stroke={a.light}
        opacity=".36"
        strokeWidth="1"
      />
      <path
        d={a.path}
        fill="none"
        stroke={a.light}
        strokeWidth="3"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {!earned && showLock && (
        <g transform="translate(51 50)" fill="none" stroke="#c6d4ed" strokeWidth="1.8">
          <circle cx="6" cy="8" r="10" fill="#172139" />
          <rect x="2" y="7" width="8" height="7" rx="1" />
          <path d="M4 7V5a2 2 0 1 1 4 0v2" />
        </g>
      )}
    </svg>
  );
}
