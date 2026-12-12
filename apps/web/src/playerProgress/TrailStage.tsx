/** The real avatar and equipment sit against the trail's illustrated orbital map. */
import { lazy, Suspense } from "react";
import type { WardrobeSlot } from "../gopher/wardrobeChoreography";
import { achievementCatalog } from "./achievements";
import { challengeColor, type Outfit, type RewardId, type TrophyId } from "./rewards";

const RewardPreview = lazy(() => import("../gopher/RewardPreview"));

const colors: Record<TrophyId, { light: string; stage: number }> = {
  "trail-pin": { light: "#92edbb", stage: 0x64d799 },
  "veteran-watch": { light: "#8be6ff", stage: 0x57c7ef },
  "distance-crown": { light: "#ffd17e", stage: 0xf4b550 },
  "jade-circlet": { light: "#c9b9ff", stage: 0xa78af4 },
  "wayfinder-sash": { light: "#ffb5dc", stage: 0xe981bd },
};

export const trophyColors = {
  ...colors,
  ...Object.fromEntries(
    achievementCatalog.map(({ id }) => {
      const light = challengeColor(id);
      return [id, { light, stage: Number.parseInt(light.slice(1), 16) }];
    }),
  ),
} as Record<RewardId, { light: string; stage: number }>;

function OrbitMap() {
  return (
    <svg
      className="journey-orbits"
      viewBox="0 0 350 255"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <g transform="translate(6 3) rotate(-19 233 125)" fill="none" stroke="currentColor">
        <ellipse cx="245" cy="136" rx="81" ry="73" strokeWidth=".55" opacity=".45" />
        <ellipse
          cx="245"
          cy="136"
          rx="106"
          ry="87"
          strokeWidth=".65"
          strokeDasharray="3 6"
          opacity=".48"
        />
        <ellipse cx="245" cy="136" rx="141" ry="101" strokeWidth=".75" opacity=".41" />
        <path
          d="M93 142C133 227 252 227 316 182"
          stroke="#ffcc9e"
          strokeWidth="1.2"
          opacity=".52"
        />
        <circle cx="339" cy="80" r="4" fill="#94e5ff" stroke="none" />
        <circle cx="121" cy="169" r="3" fill="#ffce78" stroke="none" />
      </g>
      <g fill="#dcebd0">
        <circle cx="27" cy="32" r="1.5" />
        <circle cx="125" cy="38" r="1.2" />
        <circle cx="322" cy="33" r="1.8" />
        <circle cx="85" cy="105" r="1.2" />
        <circle cx="29" cy="138" r="1" />
        <circle cx="317" cy="201" r="1.7" />
        <circle cx="140" cy="222" r="1.4" />
        <circle cx="284" cy="51" r="1.3" />
      </g>
      <path
        d="M311 108v14m-7-7h14M105 72v8m-4-4h8M160 62v10m-5-5h10"
        stroke="#fdf0f6"
        opacity=".8"
      />
    </svg>
  );
}

export function TrailStage({
  outfit,
  accent,
  costume,
  portrait = false,
  challenge = false,
  wardrobe,
  celebration,
}: {
  outfit?: Outfit | undefined;
  accent?: RewardId | undefined;
  costume?: string | undefined;
  portrait?: boolean;
  challenge?: boolean;
  wardrobe?: WardrobeSlot | undefined;
  celebration?: number | undefined;
}) {
  const tone = accent ? trophyColors[accent].stage : undefined;
  return (
    <div className="trail-stage" data-portrait={portrait}>
      <OrbitMap />
      <Suspense
        fallback={
          <span className="trail-render-note" role="status">
            Preparing your gopher…
          </span>
        }
      >
        <RewardPreview
          outfit={outfit}
          accent={tone}
          portrait={portrait}
          costume={costume}
          challenge={challenge}
          wardrobe={wardrobe}
          celebration={celebration}
        />
      </Suspense>
    </div>
  );
}
