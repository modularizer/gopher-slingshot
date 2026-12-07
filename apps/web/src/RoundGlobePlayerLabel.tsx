/** Match the trajectory's player color and identify the viewer's own card. */
import { globeShotColor } from "./matchGlobeScene";
import type { RoundGlobeShot } from "./roundGlobe";

export function RoundGlobePlayerLabel({ shot }: { shot: RoundGlobeShot }): React.JSX.Element {
  return (
    <strong className="round-globe-player" style={{ color: globeShotColor(shot) }}>
      {shot.player}
      {shot.local && (
        <>
          {" "}
          <span className="round-globe-you">You</span>
        </>
      )}
    </strong>
  );
}
