/** Personal, untimed replay globe and accessible round log. */
import { useEffect, useRef, useState } from "react";
import { globeShotColor, mountMatchGlobe, type MatchGlobeShot } from "./matchGlobeScene";
import "./matchGlobe.css";

export type { MatchGlobeShot } from "./matchGlobeScene";

function RoundLog({
  shots,
  selected,
  onSelect,
  preview,
}: {
  shots: readonly MatchGlobeShot[];
  selected: number | null;
  onSelect: (round: number | null) => void;
  preview: boolean;
}): React.JSX.Element {
  return (
    <ol className="match-globe-rounds" aria-label="Your rounds">
      {shots.map((shot) => (
        <li key={shot.round} style={{ borderInlineStartColor: globeShotColor(shot) }}>
          {preview ? (
            <button
              type="button"
              className="secondary match-globe-round-button"
              aria-pressed={selected === shot.round}
              onClick={() => {
                onSelect(selected === shot.round ? null : shot.round);
              }}
            >
              Round {shot.round}
            </button>
          ) : (
            <strong className="match-globe-round-title">Round {shot.round}</strong>
          )}
          <div className="match-globe-route">
            <span>
              <small>Start</small> {shot.originName}
            </span>
            <span>
              <small>Target</small> {shot.targetName}
            </span>
            <span className="match-globe-score">
              {shot.trajectory?.length
                ? shot.score === undefined
                  ? null
                  : `${shot.score.toLocaleString()} pts`
                : "No shot"}
            </span>
          </div>
        </li>
      ))}
    </ol>
  );
}

export default function MatchGlobe({
  shots,
}: {
  shots: readonly MatchGlobeShot[];
}): React.JSX.Element | null {
  const canvas = useRef<HTMLCanvasElement>(null);
  const mounted = useRef<ReturnType<typeof mountMatchGlobe>>(undefined);
  const [selected, setSelected] = useState<number | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  useEffect(() => {
    if (!canvas.current || !shots.length) return;
    const element = canvas.current;
    const unavailable = (): void => {
      setStatus("unavailable");
    };
    try {
      mounted.current = mountMatchGlobe(element, shots);
      setStatus("ready");
      element.addEventListener("webglcontextlost", unavailable);
    } catch {
      unavailable();
    }
    return () => {
      mounted.current?.dispose();
      mounted.current = undefined;
      element.removeEventListener("webglcontextlost", unavailable);
    };
  }, [shots]);
  if (!shots.length) return null;
  return (
    <section className="match-globe" aria-label="Your shots">
      <div className="match-globe-viewport" data-match-globe={status}>
        <canvas
          aria-label="Interactive 3D globe. Drag or use arrow keys to rotate. Pinch, scroll, or use plus and minus to zoom."
          ref={canvas}
          tabIndex={status === "ready" ? 0 : -1}
          onKeyDown={(event) => {
            if (mounted.current?.nudge(event.key)) event.preventDefault();
          }}
        />
        {status === "unavailable" && (
          <p className="match-globe-status">
            3D view is unavailable on this device. Your rounds are listed below.
          </p>
        )}
        {status === "loading" && <p className="match-globe-status">Loading globe…</p>}
      </div>
      {status === "ready" && (
        <p className="match-globe-key">
          Drag to rotate · Scroll or pinch to zoom · Dashed lines are digs
        </p>
      )}
      <RoundLog
        shots={shots}
        preview={status === "ready"}
        selected={selected}
        onSelect={(round) => {
          setSelected(round);
          mounted.current?.select(round);
        }}
      />
    </section>
  );
}
