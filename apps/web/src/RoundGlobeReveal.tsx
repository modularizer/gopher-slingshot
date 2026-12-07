/** A shared globe reveal between personal replay and the standings. */
import { playCue } from "./audio/gameAudio";
import { useEffect, useRef, useState } from "react";
import { globeShotColor, mountMatchGlobe } from "./matchGlobeScene";
import { roundGlobeBeat, roundGlobeTotalMs, type RoundGlobeShot } from "./roundGlobe";
import { RoundGlobePlayerLabel } from "./RoundGlobePlayerLabel";
import { useRoundShotPaths } from "./useRoundShotPaths";
import { defaultRoundGlobeMode, type RoundGlobeMode } from "./roundGlobeMode";
import { resultDelaysFor, type ResultDelays } from "./resultDelays";
import type { RoomState } from "./room";
import type { Place } from "./locations";
import "./matchGlobe.css";
import "./roundGlobe.css";

type Cue = { index: number; awarded: boolean; left: number };

function useGlobeSequence(
  shots: readonly RoundGlobeShot[] | undefined,
  mode: RoundGlobeMode,
  holdSeconds: ResultDelays["globeSeconds"],
  done: () => void,
) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const finish = useRef(done);
  finish.current = done;
  const [cue, setCue] = useState<Cue>({ index: 0, awarded: false, left: 0 });
  const [fallback, setFallback] = useState(false);
  useEffect(() => {
    if (!shots?.length || !canvas.current) return;
    const element = canvas.current;
    let globe: ReturnType<typeof mountMatchGlobe> | undefined;
    function unavailable(): void {
      setFallback(true);
      globe?.dispose();
      globe = undefined;
    }
    try {
      globe = mountMatchGlobe(element, shots, { animated: true });
    } catch {
      unavailable();
    }
    element.addEventListener("webglcontextlost", unavailable);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const count = shots.length;
    let frame = 0;
    let last = performance.now();
    let elapsed = 0;
    let priorIndex = -1;
    let priorProgress = -1;
    let awardFor = -1;
    function draw(index: number, progress: number): void {
      if (index === priorIndex && progress === priorProgress) return;
      priorIndex = index;
      priorProgress = progress;
      if (mode === "simultaneous") {
        globe?.revealTogether(progress, !reduce.matches);
      } else {
        globe?.reveal(index, progress, !reduce.matches);
      }
    }
    function tick(now: number): void {
      if (!document.hidden) elapsed += Math.min(180, now - last);
      last = now;
      const beat = roundGlobeBeat(elapsed, count, reduce.matches || !globe, mode, holdSeconds);
      if (beat.done) {
        finish.current();
        return;
      }
      draw(beat.index, beat.progress);
      if (beat.awarded && beat.index !== awardFor) {
        awardFor = beat.index;
        playCue("jingle_score", { gain: 0.32 });
      }
      const left = Math.max(
        1,
        Math.ceil(
          (roundGlobeTotalMs(count, reduce.matches || !globe, mode, holdSeconds) - elapsed) / 1000,
        ),
      );
      setCue((old) =>
        old.index === beat.index && old.awarded === beat.awarded && old.left === left
          ? old
          : { index: beat.index, awarded: beat.awarded, left },
      );
      frame = window.requestAnimationFrame(tick);
    }
    // Paint the first trace before consuming its allotted time.
    draw(0, 0);
    frame = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(frame);
      element.removeEventListener("webglcontextlost", unavailable);
      globe?.dispose();
    };
  }, [shots, mode, holdSeconds]);
  return { canvas, cue, fallback };
}

function ShotCard({
  shot,
  awarded,
  compact = false,
}: {
  shot: RoundGlobeShot;
  awarded: boolean;
  compact?: boolean;
}): React.JSX.Element {
  return (
    <div className="round-globe-shot" style={{ borderInlineStartColor: globeShotColor(shot) }}>
      <div>
        <RoundGlobePlayerLabel shot={shot} />
        {(!compact || !shot.fired) && (
          <small>{shot.fired ? shot.originName + " → " + shot.targetName : "No shot"}</small>
        )}
      </div>
      {awarded && (
        <span className="round-globe-points">
          {shot.score.toLocaleString()} <small>pts</small>
        </span>
      )}
    </div>
  );
}

function RoundGlobeViewport({
  canvas,
  fallback,
  loading,
  active,
  awarded,
}: {
  canvas: React.RefObject<HTMLCanvasElement | null>;
  fallback: boolean;
  loading: boolean;
  active: RoundGlobeShot | undefined;
  awarded: boolean;
}): React.JSX.Element {
  return (
    <div
      className="match-globe-viewport round-globe-viewport"
      data-stage={fallback ? "fallback" : "globe"}
    >
      <canvas ref={canvas} aria-hidden="true" />
      {loading && (
        <span className="round-globe-loading" role="status">
          Plotting the shots…
        </span>
      )}
      {active && (
        <div className="round-globe-active" role="status">
          <ShotCard shot={active} awarded={awarded} />
        </div>
      )}
    </div>
  );
}

export default function RoundGlobeReveal({
  state,
  target,
  localId,
  onDone,
}: {
  state: RoomState;
  target: Place;
  localId: string | undefined;
  onDone: () => void;
}): React.JSX.Element {
  const shots = useRoundShotPaths(state, target, localId);
  const mode = state.roundGlobeMode ?? defaultRoundGlobeMode;
  const together = mode === "simultaneous";
  const hold = resultDelaysFor(state).globeSeconds;
  const { canvas, cue, fallback } = useGlobeSequence(shots, mode, hold, onDone);
  const active = together ? undefined : shots?.[cue.index];
  const numbered = together ? undefined : shots?.length;
  return (
    <div className="round-globe" aria-label="Round shot review">
      <RoundGlobeViewport
        canvas={canvas}
        fallback={fallback}
        loading={!shots}
        active={active}
        awarded={cue.awarded}
      />
      {together && shots && (
        <div className="round-globe-scores" role="status">
          {shots.map((shot) => (
            <ShotCard key={shot.playerId} shot={shot} awarded={cue.awarded} compact />
          ))}
        </div>
      )}
      <div className="round-review-controls">
        {numbered !== undefined && (
          <small aria-hidden="true">
            {cue.index + 1} / {numbered}
          </small>
        )}
        <button type="button" className="review-next" onClick={onDone}>
          Skip to standings
          {shots && (
            <span className="review-countdown" aria-label={`${cue.left.toString()} seconds`}>
              {cue.left}s
            </span>
          )}
        </button>
      </div>
    </div>
  );
}
