/** A shared globe reveal between personal replay and the standings. */
import { createAdvanceClock } from "./advanceClock";
import { AdvanceCountdownButton } from "./AdvanceCountdownButton";
import { playCue } from "./audio/gameAudio";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { globeShotColor, mountMatchGlobe } from "./matchGlobeScene";
import { roundGlobeBeat, roundRevealBeat, type RoundGlobeShot } from "./roundGlobe";
import { useRoundViewFullscreen } from "./roundViewFullscreen";
import { roundLandingControls, withLiveRoundScore } from "./roundLandingControls";
import { RoundGlobeSurface } from "./RoundGlobeSurface";
import { RoundGlobePlayerLabel } from "./RoundGlobePlayerLabel";
import { useRoundShotPaths } from "./useRoundShotPaths";
import { defaultRoundGlobeMode, type RoundGlobeMode } from "./roundGlobeMode";
import { resultDelaysFor, type ResultDelays } from "./resultDelays";
import type { RoomState } from "./room";
import type { Place } from "./locations";
import "./matchGlobe.css";
import "./roundGlobe.css";
type Cue = { index: number; awarded: boolean; step: number };
type RevealClock = { remainingMs: number; durationMs: number };
function useGlobeSequence(
  shots: readonly RoundGlobeShot[] | undefined,
  mode: RoundGlobeMode,
  holdSeconds: ResultDelays["globeSeconds"],
  done: () => void,
  paused: boolean,
  forced: boolean,
  hasTrajectory: boolean,
  overview: boolean,
) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const globeRef = useRef<ReturnType<typeof mountMatchGlobe>>(null);
  const finish = useRef(done);
  finish.current = done;
  const hold = useRef(paused);
  hold.current = paused;
  const skip = useRef(forced);
  skip.current = forced;
  const [cue, setCue] = useState<Cue>({ index: 0, awarded: false, step: 0 });
  const [fallback, setFallback] = useState(false);
  const [clock, setClock] = useState<RevealClock>();
  useEffect(() => {
    if (!shots?.length || !canvas.current) return;
    const element = canvas.current;
    let globe: ReturnType<typeof mountMatchGlobe> | undefined;
    function unavailable(): void {
      setFallback(true);
      globe?.dispose();
      globe = undefined;
      globeRef.current = null;
    }
    try {
      globe = mountMatchGlobe(element, shots, {
        animated: true,
        landingOverview: overview,
        landingCloseup: true,
      });
      globeRef.current = globe;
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
    const reportClock = createAdvanceClock();
    const updateClock = (remainingMs: number, durationMs: number): void => {
      setClock({ remainingMs, durationMs });
    };
    function tick(now: number): void {
      if (!document.hidden && !hold.current) elapsed += Math.min(180, now - last);
      last = now;
      const reduced = reduce.matches || !globe;
      const beat = roundGlobeBeat(elapsed, count, reduced, mode, holdSeconds);
      const { step, done, durationMs } = roundRevealBeat(
        elapsed,
        count,
        reduced,
        mode,
        holdSeconds,
        hasTrajectory,
      );
      if (done || skip.current) {
        globe?.revealTogether(1, false);
        finish.current();
        return;
      }
      reportClock(elapsed, durationMs, updateClock);
      draw(beat.index, beat.progress);
      if (step >= 3 && beat.awarded && beat.index !== awardFor) {
        awardFor = beat.index;
        playCue("jingle_score", { gain: 0.32 });
      }
      setCue((old) =>
        old.index === beat.index && old.step === step && old.awarded === beat.awarded
          ? old
          : { index: beat.index, awarded: beat.awarded, step },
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
      globeRef.current = null;
    };
  }, [shots, mode, holdSeconds, hasTrajectory, overview]);
  return { canvas, cue, fallback, clock, globeRef };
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
interface RevealProps {
  state: RoomState;
  target: Place;
  localId: string | undefined;
  onDone: () => void;
  finished: boolean;
  trajectoryExpanded?: boolean;
  header: ReactNode;
  distance: ReactNode;
  comparison?: ReactNode;
  trajectory?: ReactNode;
  points: ReactNode;
  standings: (shots: readonly RoundGlobeShot[] | undefined) => ReactNode;
  advance: ReactNode;
}
export default function RoundGlobeReveal(props: RevealProps): React.JSX.Element {
  const { state, target, localId, onDone, finished, trajectoryExpanded = false } = props;
  const { shots, overview } = useRoundShotPaths(state, target, localId);
  const mode = globeMode(state, overview);
  const hold = resultDelaysFor(state).globeSeconds;
  const { frame, full, toggle } = useRoundViewFullscreen();
  const { canvas, cue, fallback, clock, globeRef } = useGlobeSequence(
    shots,
    mode,
    hold,
    onDone,
    full || trajectoryExpanded,
    finished,
    Boolean(props.trajectory),
    overview,
  );
  const landingControls = roundLandingControls({
    shots,
    state,
    localId,
    finished,
    fallback,
    full,
    toggle,
    globeRef,
  });
  const step = finished ? 5 : cue.step;
  const active = mode === "sequential" ? shots?.[cue.index] : undefined;
  const globe = (
    <div ref={frame} className="round-expandable globe-expand-frame" data-expanded={full}>
      <RoundGlobeSurface
        canvas={canvas}
        fallback={fallback}
        full={full}
        viewportClass="round-globe-viewport"
        {...landingControls}
      >
        <RevealCue
          shots={shots}
          active={active}
          awarded={step >= 3 && cue.awarded}
          finished={step > 0}
        />
      </RoundGlobeSurface>
      {full && <RevealScores shots={shots} awarded={step >= 3} results={state.results} />}
    </div>
  );
  return (
    <RevealLayout
      {...props}
      step={step}
      globe={globe}
      clock={clock}
      standings={props.standings(shots)}
    />
  );
}
function globeMode(state: RoomState, overview: boolean): RoundGlobeMode {
  return overview ? "simultaneous" : (state.roundGlobeMode ?? defaultRoundGlobeMode);
}
function RevealLayout({
  step,
  globe,
  header,
  distance,
  comparison,
  trajectory,
  points,
  standings,
  advance,
  onDone,
  clock,
}: Omit<RevealProps, "standings"> & {
  standings: ReactNode;
  step: number;
  globe: ReactNode;
  clock: RevealClock | undefined;
}): React.JSX.Element {
  const panels = useRevealMotion(step);
  const facts = comparisonPanel(step, comparison);
  return (
    <div className="round-globe round-merged-review" aria-label="Round shot review">
      {header}
      <div
        ref={panels}
        className="round-reveal-panels"
        data-step={step}
        data-trajectory={Boolean(trajectory)}
        data-comparison={Boolean(facts)}
      >
        <div className="round-merged-globe" data-moment="globe">
          {globe}
        </div>
        {step >= 1 && (
          <div className="round-merged-distance" data-moment="distance">
            {distance}
          </div>
        )}
        {step >= 2 && trajectory && (
          <div className="round-merged-trajectory" data-moment="trajectory">
            {trajectory}
          </div>
        )}
        {step >= 3 && (
          <div className="round-merged-points" data-moment="points">
            {points}
          </div>
        )}
        {facts}
        {step >= 4 && (
          <div className="round-merged-podium" data-moment="standings">
            {standings}
          </div>
        )}
      </div>
      <div className="round-review-controls">
        {step >= 5 ? (
          advance
        ) : (
          <AdvanceCountdownButton
            className="review-next"
            label="Show results"
            remainingMs={clock?.remainingMs}
            durationMs={clock?.durationMs}
            onClick={onDone}
          />
        )}
      </div>
    </div>
  );
}
function comparisonPanel(step: number, comparison: ReactNode) {
  if (step < 5 || !comparison) return null;
  return (
    <div className="round-merged-comparison" data-moment="comparison">
      {comparison}
    </div>
  );
}
/** Reflow once, then animate a uniform scale and translate. WebGL canvases are not resized every frame. */
function useRevealMotion(step: number) {
  const panels = useRef<HTMLDivElement>(null);
  const previous = useRef(new Map<Element, DOMRect>());
  const motions = useRef(new Map<Element, Animation>());
  useLayoutEffect(() => {
    if (!panels.current) return;
    const next = new Map<Element, DOMRect>();
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const expanded = panels.current.querySelector('[data-expanded="true"]');
    const animate = !reduced && !expanded;
    for (const tile of panels.current.children) {
      motions.current.get(tile)?.cancel();
      const rect = tile.getBoundingClientRect();
      const prior = previous.current.get(tile);
      next.set(tile, rect);
      const motion = animate ? animateRevealTile(tile, rect, prior) : undefined;
      if (motion) motions.current.set(tile, motion);
    }
    previous.current = next;
  }, [step]);
  return panels;
}
function animateRevealTile(tile: Element, rect: DOMRect, prior: DOMRect | undefined) {
  if (!rect.width || !rect.height) return;
  const dx = prior ? prior.x + prior.width / 2 - (rect.x + rect.width / 2) : 0;
  const dy = prior ? prior.y + prior.height / 2 - (rect.y + rect.height / 2) : 8;
  const scale = prior ? Math.min(prior.width / rect.width, prior.height / rect.height) : 0.94;
  if (prior && Math.abs(dx) + Math.abs(dy) < 1 && Math.abs(scale - 1) < 0.01) return;
  return tile.animate(
    [
      { translate: `${dx.toFixed(1)}px ${dy.toFixed(1)}px`, scale, opacity: prior ? 1 : 0 },
      { translate: "0px 0px", scale: 1, opacity: 1 },
    ],
    { duration: 360, easing: "cubic-bezier(.2,.8,.25,1)" },
  );
}
function RevealCue({
  shots,
  active,
  awarded,
  finished,
}: {
  shots: readonly RoundGlobeShot[] | undefined;
  active: RoundGlobeShot | undefined;
  awarded: boolean;
  finished: boolean;
}) {
  if (!shots)
    return (
      <span className="round-globe-loading" role="status">
        Plotting the shots…
      </span>
    );
  if (shots.length === 0)
    return (
      <span className="round-globe-loading" role="status">
        No shots this round.
      </span>
    );
  if (!active || finished) return null;
  return (
    <div className="round-globe-active" role="status">
      <ShotCard shot={active} awarded={awarded} />
    </div>
  );
}

function RevealScores({
  shots,
  awarded,
  results,
}: {
  shots: readonly RoundGlobeShot[] | undefined;
  awarded: boolean;
  results: RoomState["results"];
}) {
  if (!shots) return null;
  return (
    <div className="round-globe-scores" aria-label="Players on the globe">
      {shots.map((shot) => (
        <ShotCard
          key={shot.playerId}
          shot={withLiveRoundScore(shot, results)}
          awarded={awarded}
          compact
        />
      ))}
    </div>
  );
}
