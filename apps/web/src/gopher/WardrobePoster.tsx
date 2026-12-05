/** The actual first-turntable frame with editable owner plaques over the raster backdrop. */
import { useSyncExternalStore } from "react";
import { costumes } from "./costumes";
import { gameStageAsset } from "./stageAssets";
import { compactWardrobeQuery, wrapStop } from "./turntableMotion";

// Exported from the five real seat anchors with the 360 × 230 mobile camera at rest.
const anchors = [
  [139, 178],
  [208, 187],
  [322, 191],
  [441, 188],
  [522, 179],
] as const;

function subscribe(change: () => void): () => void {
  const media = matchMedia(compactWardrobeQuery);
  media.addEventListener("change", change);
  return () => {
    media.removeEventListener("change", change);
  };
}
const small = (): boolean => matchMedia(compactWardrobeQuery).matches;
const server = (): boolean => false;

export function useCompactWardrobe(): boolean {
  return useSyncExternalStore(subscribe, small, server);
}

function displayName(value: string): string {
  const chars = Array.from(value);
  return chars.length > 15 ? chars.slice(0, 14).join("") + "…" : value;
}

export function WardrobePoster({
  index,
  claims,
}: {
  index: number;
  claims?: ReadonlyMap<string, string> | undefined;
}): React.JSX.Element | null {
  const costume = costumes[index];
  if (!costume) return null;
  return (
    <svg
      className="wardrobe-poster"
      viewBox="0 0 720 460"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <image
        href={gameStageAsset("wardrobe-posters/" + costume.id + ".webp")}
        width="720"
        height="460"
      />
      {anchors.map(([x, y], slot) => {
        const neighbor = costumes[wrapStop(index + slot - 2, costumes.length)];
        const owner = neighbor && claims?.get(neighbor.id);
        if (!owner) return null;
        return (
          <g
            key={neighbor.id}
            data-claimed-costume={neighbor.id}
            transform={`translate(${x.toString()} ${y.toString()})`}
          >
            <rect x="-54" y="-11" width="108" height="22" rx="6" fill="#132526" stroke="#ffd998" />
            <text
              x="0"
              y="0"
              fill="#fff2ca"
              textAnchor="middle"
              dominantBaseline="central"
              fontSize="11"
              fontWeight="700"
            >
              {displayName(owner)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
