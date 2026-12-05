/** Decorative, offline illustrations for the goal, aiming controls, and locked pull. */
import type { ReactNode } from "react";

const ink = "#142b2b";
const mint = "#a8efd0";
const cream = "#fff1ce";
const orange = "#ff9d62";
const gold = "#ffcc83";
const grid = "#70a59a";

function Frame({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <svg viewBox="0 0 480 220" aria-hidden="true" focusable="false">
      <rect width="480" height="220" rx="20" fill="#112826" />
      <path
        d="M0 183C86 147 148 186 225 167S365 138 480 170v30a20 20 0 0 1-20 20H20a20 20 0 0 1-20-20Z"
        fill="#1a3731"
      />
      <path
        d="M0 197c82-38 160 2 233-15s159-24 247 3M0 208c102-26 171 4 236-9s166-20 244 0"
        fill="none"
        stroke={grid}
        strokeWidth="1"
        opacity=".21"
      />
      <path
        d="M33 44h10m-5-5v10m390 8h10m-5-5v10M270 27h8m-4-4v8M65 105h7m-3.5-3.5v7"
        fill="none"
        stroke={cream}
        strokeLinecap="round"
        opacity=".26"
      />
      <g fill={mint} opacity=".42">
        <circle cx="95" cy="28" r="1.6" />
        <circle cx="390" cy="33" r="1.7" />
        <circle cx="451" cy="117" r="1.6" />
        <circle cx="30" cy="134" r="1.5" />
      </g>
      {children}
    </svg>
  );
}

function Line({
  d,
  color,
  weight,
}: {
  d: string;
  color: string;
  weight: string;
}): React.JSX.Element {
  return (
    <path
      d={d}
      fill="none"
      stroke={color}
      strokeWidth={weight}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

function GopherMark(): React.JSX.Element {
  return (
    <g stroke={ink} strokeWidth="2" strokeLinejoin="round">
      <path d="M-15 4C-15-8-8-12 0-12S15-8 15 4c0 9-7 13-15 13S-15 13-15 4Z" fill={orange} />
      <ellipse cx="-10" cy="-8" rx="5" ry="6" fill={orange} />
      <ellipse cx="10" cy="-8" rx="5" ry="6" fill={orange} />
      <path
        d="M-12 3C-12-5-7-8 0-8s12 3 12 11c0 7-5 11-12 11S-12 10-12 3Z"
        fill={orange}
        stroke="none"
      />
      <path
        d="M-10 6c0-3 3-6 7-6l3 2L3 0c4 0 7 3 7 6s-5 6-10 6-10-3-10-6Z"
        fill={cream}
        stroke="none"
      />
      <path d="M-3 8h6v5h-6z" fill="#fffaf0" strokeWidth="1.35" />
      <path d="M-6-2v.6m12-.6v.6" fill="none" strokeLinecap="round" strokeWidth="2.6" />
      <path d="M-2 4h4L0 6Z" fill={ink} strokeLinecap="round" />
    </g>
  );
}

/** Show the player aiming from an origin toward a named spot on Earth. */
export function GoalArt(): React.JSX.Element {
  return (
    <Frame>
      <ellipse cx="239" cy="192" rx="121" ry="9" fill="#0e2220" opacity=".74" />
      <circle cx="237" cy="111" r="79" fill="#285149" stroke="#76a499" strokeWidth="2" />
      <path
        d="m190 54 24-9 16 7 6 9-13 8-1 11-15 5-6 13-14 2-7-13-15-3 12-22Zm27 48 24 6 14 12-4 14-8 8-4 19-13 15-7-3 3-16-7-14-5-17Zm45-34 15-13 15 7 8 14 11 7 3 21-8 14-20-5-14-9-11 2-8-10 3-13Zm22 62 16 5-1 12-13 10-10-1-3-9Z"
        fill="#477465"
        stroke="#5b8876"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <g fill="none" stroke="#8cb4a5" strokeWidth="1" opacity=".48">
        <ellipse cx="237" cy="111" rx="47" ry="79" />
        <ellipse cx="237" cy="111" rx="20" ry="79" />
        <path d="M159 111h156m-146-38c39 17 97 17 136 0m-136 76c39-17 97-17 136 0" />
      </g>
      <Line d="M175 130C192 105 240 80 292 90" color="#0d332d" weight="9" />
      <Line d="M175 130C192 105 240 80 292 90" color={mint} weight="4.4" />
      <Line d="m272 81 16 9-16 5" color={mint} weight="3" />
      <circle cx="176" cy="129" r="6" fill={cream} stroke="#2e6351" strokeWidth="2" />
      <g transform="translate(158 147) rotate(-12) scale(1.04)">
        <GopherMark />
      </g>
      <circle
        cx="295"
        cy="93"
        r="15"
        fill="none"
        stroke={orange}
        strokeDasharray="3 4"
        strokeWidth="2"
      />
      <path
        d="M312 63a17 17 0 1 1 34 0c0 10-17 25-17 25s-17-15-17-25Z"
        fill={orange}
        stroke={ink}
        strokeWidth="3"
      />
      <circle cx="329" cy="62" r="5" fill={cream} />
    </Frame>
  );
}

/** Compare tilting a phone with dragging the scenery on a computer. */
export function AimArt(): React.JSX.Element {
  return (
    <Frame>
      <rect x="48" y="31" width="181" height="158" rx="18" fill="#213d36" stroke="#4b7568" />
      <rect x="251" y="31" width="181" height="158" rx="18" fill="#213d36" stroke="#4b7568" />
      <g transform="translate(138 110) rotate(-15)">
        <rect
          x="-32"
          y="-60"
          width="64"
          height="120"
          rx="12"
          fill="#0f2423"
          stroke={cream}
          strokeWidth="3"
        />
        <rect x="-25" y="-48" width="50" height="93" rx="5" fill="#326054" />
        <path d="M-24 13h48v31h-48z" fill="#264640" />
        <path
          d="M-24 24H24M-24 34H24M0 12l-17 32m17-32 17 32"
          fill="none"
          stroke="#75aa96"
          opacity=".5"
        />
        <Line d="M0 19v-49m-12 13L0-30l12 13" color={mint} weight="3.5" />
        <path d="M-8 52H8" stroke={cream} strokeWidth="2" strokeLinecap="round" />
      </g>
      <Line
        d="M84 81c-10 14-13 28-9 45m-7-5 8 8 6-10m109 22c9-13 11-27 7-41m7 5-8-9-6 10"
        color={orange}
        weight="3.5"
      />
      <rect
        x="272"
        y="60"
        width="140"
        height="93"
        rx="8"
        fill="#102825"
        stroke={cream}
        strokeWidth="2.8"
      />
      <rect x="278" y="68" width="128" height="74" rx="4" fill="#2e5147" />
      <path d="m278 111 24-21 18 16 25-24 40 30 21-8v34H278Z" fill="#4d7561" />
      <path d="M278 120h128v19H278z" fill="#29473d" />
      <path
        d="M281 127h122m-109-9-8 20m25-20-5 22m24-22-2 22m25-22 3 22m20-22 9 22"
        stroke="#69a18b"
        opacity=".48"
      />
      <Line d="M303 110c18-13 46-13 63 0m-9-1 10 2-4-9m-57-1-5 10 11-1" color={mint} weight="2.7" />
      <Line d="M328 169h28m-14-15v15" color={cream} weight="3" />
      <path
        d="m361 115 9 31 7-11 13-4Z"
        fill={orange}
        stroke={ink}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
    </Frame>
  );
}

/** Show the pull, the locked saddle, and the separate launch action. */
export function LaunchArt(): React.JSX.Element {
  return (
    <Frame>
      <path d="M99 168h115" stroke="#26483d" strokeWidth="13" strokeLinecap="round" />
      <Line
        d="M157 167v-56M157 133c-21-12-34-28-45-56m45 56c21-12 34-28 45-56"
        color={ink}
        weight="19"
      />
      <Line
        d="M157 167v-56M157 132c-21-12-34-28-45-55m45 55c21-12 34-28 45-55"
        color="#c48553"
        weight="12"
      />
      <path
        d="M154 158v-14m-17-27c-8-7-13-15-19-26m55 26c8-7 13-15 19-26"
        fill="none"
        stroke={gold}
        strokeWidth="2.7"
        strokeLinecap="round"
        opacity=".75"
      />
      <Line d="m112 75 44 76 46-76" color={mint} weight="3.6" />
      <path
        d="m112 75 44 29 46-29"
        fill="none"
        stroke={mint}
        strokeWidth="2"
        opacity=".4"
        strokeLinecap="round"
        strokeDasharray="4 6"
      />
      <Line d="M136 154q20 11 40 0" color="#182b28" weight="8" />
      <g transform="translate(157 142) scale(1.08)">
        <GopherMark />
      </g>
      <Line d="M82 68v76m-9-10 9 11 9-11" color={orange} weight="3.8" />
      <Line d="M219 122h30m-9-8 9 8-9 8" color={mint} weight="3" />
      <rect x="266" y="59" width="141" height="49" rx="13" fill="#294539" stroke="#72a492" />
      <Line d="M286 81v-4a7 7 0 0 1 14 0v4m-16 0h18v14h-18Zm9 6v3" color={mint} weight="2.6" />
      <text
        x="317"
        y="91"
        fill={cream}
        fontSize="16"
        fontWeight="750"
        fontFamily="system-ui,sans-serif"
      >
        Locked
      </text>
      <rect x="266" y="123" width="141" height="49" rx="13" fill={orange} stroke="#ffbd87" />
      <path
        d="m287 153 15-14-5 15-3-4-5-1"
        fill={ink}
        stroke={ink}
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <text
        x="317"
        y="153"
        fill={ink}
        fontSize="17"
        fontWeight="800"
        fontFamily="system-ui,sans-serif"
      >
        Launch
      </text>
    </Frame>
  );
}
