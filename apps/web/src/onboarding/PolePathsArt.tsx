/** A polar view: latitude stays in a loop, meridians meet at the pole. */
import { useId } from "react";
import type { Hemisphere } from "./guideHemisphere";

export function PolePathsArt({ hemisphere }: { hemisphere: Hemisphere }): React.JSX.Element {
  const water = useId();
  const south = hemisphere === "south";
  return (
    <svg
      viewBox="0 0 432 218"
      role="img"
      aria-label={
        south
          ? "A penguin following east or west circles the South Pole. North and south follow lines through the pole."
          : "A polar bear following east or west circles the North Pole. North and south follow lines through the pole."
      }
      fontFamily="system-ui, sans-serif"
    >
      <defs>
        <radialGradient id={water} cx=".42" cy=".24" r=".85">
          <stop stopColor="#438a91" />
          <stop offset="1" stopColor="#16404d" />
        </radialGradient>
      </defs>
      <rect width="432" height="218" fill="#10242d" />
      <ellipse
        cx="225"
        cy="124"
        rx="150"
        ry="85"
        fill={`url(#${water})`}
        stroke="#62a2ab"
        strokeWidth="2"
      />
      <path
        d="M125 91c22-23 58-34 100-34s80 12 98 34c-36 16-65 21-98 21s-63-4-100-21Z"
        fill="#a3c7ba"
        opacity=".66"
      />
      <g fill="none" stroke="#a1c9c5" opacity=".42">
        <ellipse cx="225" cy="100" rx="95" ry="46" />
        <ellipse cx="225" cy="128" rx="129" ry="59" />
        <path d="M87 141Q153 117 225 68Q297 117 363 141 M225 69Q182 121 153 192 M225 69Q280 121 298 192" />
      </g>
      <path
        d="M225 66Q222 130 225 198"
        fill="none"
        stroke="#a5fbd4"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="m218 79 7-12 7 12m-14 107 7 12 7-12"
        fill="none"
        stroke="#a5fbd4"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <ellipse
        cx="225"
        cy="101"
        rx="96"
        ry="44"
        fill="none"
        stroke="#ffce83"
        strokeWidth="4"
        strokeDasharray="7 5"
      />
      <path
        d="m125 100 4 11 9-6m188-4-3-11-9 6"
        fill="none"
        stroke="#ffce83"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="225" cy="69" r="5" fill="#e9fafa" stroke="#1b4150" strokeWidth="1.5" />
      <path
        d="m225 61 0-17m-91 89-33 12H32m199 22 50 12h116"
        fill="none"
        stroke="#d7e9df"
        strokeWidth="1.2"
        strokeOpacity=".72"
      />
      <g
        fill="#f2f7ed"
        fontWeight="780"
        fontSize="19"
        style={{ paintOrder: "stroke", stroke: "#10242d", strokeWidth: 3 }}
      >
        <text x="225" y="38" textAnchor="middle">
          {south ? "South Pole" : "North Pole"}
        </text>
        <text x="20" y="143" fill="#ffce83">
          E / W
        </text>
        <text x="410" y="177" fill="#a5fbd4" textAnchor="end">
          N / S
        </text>
      </g>
      {south ? <Penguin /> : <Bear />}
    </svg>
  );
}

function Bear(): React.JSX.Element {
  return (
    <g
      transform="translate(306 108) rotate(-11)"
      stroke="#314a52"
      strokeWidth="1.7"
      strokeLinejoin="round"
    >
      <path
        d="M-28 10c0-11 9-18 20-18h18c11 0 17 7 18 15l-3 11H13l-2-7H-8l-5 9h-11l2-10Z"
        fill="#f1f8f3"
      />
      <path d="M9-10q9-9 18-3l10 6 9 4-3 7-13 1-9 6-12-3Z" fill="#fff9ed" />
      <circle cx="23" cy="-13" r="3.7" fill="#e7f3e8" />
      <circle cx="30" cy="-5" r="1.5" fill="#17272d" stroke="none" />
      <path d="M45-3l-4 1 1 4" fill="#17272d" />
    </g>
  );
}

function Penguin(): React.JSX.Element {
  return (
    <g
      transform="translate(320 111) rotate(13)"
      stroke="#152831"
      strokeWidth="1.7"
      strokeLinejoin="round"
    >
      <path d="M-12 17q-3-8 1-13h21l4 13-9 2-3-4-3 4Z" fill="#ffc17c" />
      <path d="M-15 3q-2-14 7-18 10-7 22 1 7 7 3 18-5 12-17 12-11 0-15-13Z" fill="#20334b" />
      <path d="M-4 0q0-7 8-9 8 2 8 10-1 9-7 10-10 1-9-11Z" fill="#fff5dc" stroke="none" />
      <path d="M13-7l10 4-10 3" fill="#ffc17c" />
      <circle cx="10" cy="-8" r="1.6" fill="#fff" stroke="none" />
    </g>
  );
}
