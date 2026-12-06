/** Separate the polar intuition from an actual shot and its initial heading. */
import { useState } from "react";
import { PolePathsArt } from "./PolePathsArt";
import { RouteGlobeArt } from "./RouteGlobeArt";
import { guideLocationBand, type Hemisphere } from "./guideHemisphere";

export function PoleLesson({
  hemisphere,
  choose,
}: {
  hemisphere: Hemisphere;
  choose: (hemisphere: Hemisphere) => void;
}): React.JSX.Element {
  const south = hemisphere === "south";
  return (
    <>
      <figure className="guide-art">
        <PolePathsArt hemisphere={hemisphere} />
      </figure>
      <ul className="guide-copy">
        <li>
          <strong>North/south:</strong> meridians run from pole to pole
        </li>
        <li>
          <strong>East/west:</strong> latitude rings. Gophers can’t turn to follow them. Only at the
          equator can a shot stay due east or west.
        </li>
      </ul>
      <div className="guide-hemispheres" aria-label="Choose a hemisphere" role="group">
        <button
          type="button"
          className="secondary"
          aria-pressed={!south}
          onClick={() => {
            choose("north");
          }}
        >
          Northern Hemisphere
        </button>
        <button
          type="button"
          className="secondary"
          aria-pressed={south}
          onClick={() => {
            choose("south");
          }}
        >
          Southern Hemisphere
        </button>
      </div>
    </>
  );
}

function localAimingTip(
  band: ReturnType<typeof guideLocationBand>,
  hemisphere: Hemisphere,
): string {
  if (band === "equator-north" || band === "equator-south") {
    return "Since you’re near the equator, aiming due east or west stays closer to your latitude.";
  }
  const south = band ? band === "south" : hemisphere === "south";
  const region = south ? "Southern" : "Northern";
  const prefix = band ? `Since you’re in the ${region} Hemisphere` : `In the ${region} Hemisphere`;
  return `${prefix}, long shots east or west usually need more ${south ? "south" : "north"} than you’d think.`;
}

export function GlobeLesson({ hemisphere }: { hemisphere: Hemisphere }): React.JSX.Element {
  const [compare, setCompare] = useState(false);
  const [band] = useState(guideLocationBand);
  const aimingTip = localAimingTip(band, hemisphere);
  const south = hemisphere === "south";
  const route = south ? "Cape Town → Sydney" : "San Francisco → Tokyo";
  return (
    <>
      <figure className="guide-art">
        <RouteGlobeArt compare={compare} hemisphere={hemisphere} />
      </figure>
      <button
        className="secondary guide-compare"
        type="button"
        aria-pressed={compare}
        onClick={() => {
          setCompare(!compare);
        }}
      >
        {south ? "Compare due east" : "Compare due west"}
      </button>
      <span className="guide-sr-only" aria-live="polite">
        {compare
          ? south
            ? "Starting due east misses Sydney to the north."
            : "Starting due west misses Tokyo to the south."
          : ""}
      </span>
      <p className="guide-sr-only">
        {route}: start {south ? "southeast" : "northwest"}.
      </p>
      <ul className="guide-copy">
        <li>
          <strong>Heading</strong> = where you point. No steering mid-flight.
        </li>
        <li>
          <strong>Quick tip:</strong> {aimingTip}
        </li>
      </ul>
    </>
  );
}
