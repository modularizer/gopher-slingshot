/** The round's results on the real textured globe: everyone's shots, draggable, nothing animated. */
import { useEffect, useRef, useState } from "react";
import { globeShotColor, mountMatchGlobe } from "./matchGlobeScene";
import { RoundGlobePlayerLabel } from "./RoundGlobePlayerLabel";
import { useRoundShotPaths } from "./useRoundShotPaths";
import type { RoomState } from "./room";
import type { Place } from "./locations";
import "./matchGlobe.css";
import "./roundGlobe.css";

export default function RoundResultsGlobe({
  state,
  target,
  localId,
}: {
  state: RoomState;
  target: Place;
  localId: string | undefined;
}): React.JSX.Element {
  const { shots, overview } = useRoundShotPaths(state, target, localId);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    if (!shots?.length || !canvas.current) return;
    const element = canvas.current;
    let globe: ReturnType<typeof mountMatchGlobe> | undefined;
    const fail = (): void => {
      setUnavailable(true);
    };
    try {
      globe = mountMatchGlobe(element, shots, { compactResults: true, landingOverview: overview });
    } catch {
      fail();
    }
    element.addEventListener("webglcontextlost", fail);
    return () => {
      element.removeEventListener("webglcontextlost", fail);
      globe?.dispose();
    };
  }, [shots, overview]);
  return (
    <div className="results-globe" aria-label="Where everyone's shots landed">
      <div
        className="match-globe-viewport results-globe-viewport"
        data-stage={unavailable ? "fallback" : "globe"}
      >
        <canvas ref={canvas} aria-label="Draggable globe of this round's shots" />
        {!shots && (
          <span className="round-globe-loading" role="status">
            Plotting the shots…
          </span>
        )}
      </div>
      <ul className="results-globe-key">
        {shots?.map((shot) => (
          <li key={shot.playerId} style={{ borderInlineStartColor: globeShotColor(shot) }}>
            <RoundGlobePlayerLabel shot={shot} />
            <span>{shot.fired ? `${shot.score.toLocaleString()} pts` : "No shot"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
