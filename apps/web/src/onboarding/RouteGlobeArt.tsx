/** Crops of the tutorial's Earth render, with a matching Southern Hemisphere illustration. */
import type { Hemisphere } from "./guideHemisphere";

export function RouteGlobeArt({
  compare,
  hemisphere,
}: {
  compare: boolean;
  hemisphere: Hemisphere;
}): React.JSX.Element {
  const south = hemisphere === "south";
  const path = south
    ? "Cape Town to Sydney: start southeast to reach Sydney."
    : "San Francisco to Tokyo: start northwest to reach Tokyo.";
  const miss = south
    ? " The dashed due-east route misses Sydney to the north."
    : " The dashed due-west route misses Tokyo to the south.";
  return (
    <img
      src={`${import.meta.env.BASE_URL}guide/globe-route-${hemisphere}${compare ? "-compare" : ""}.webp`}
      width={480}
      height={252}
      alt={path + (compare ? miss : "")}
    />
  );
}
