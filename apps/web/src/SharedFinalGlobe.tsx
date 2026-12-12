/** Compact, incrementally plotted multiplayer recap; no separate globe per player. */
import { useEffect, useMemo, useRef, useState } from "react";
import { mountMatchGlobe } from "./matchGlobeScene";
import { streamMatchPaths } from "./sharedMatchPathStream";
import { playerOverlayJobs, sharedGlobePlan, type SharedPathJob } from "./sharedMatchPaths";
import "./matchGlobe.css";

function useSharedGlobe(jobs: SharedPathJob[], selectedId: string | undefined) {
  const plan = useMemo(() => sharedGlobePlan(jobs), [jobs]);
  const viewport = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof mountMatchGlobe>>(undefined);
  const selection = useRef(selectedId);
  selection.current = selectedId;
  const [plotted, setPlotted] = useState(0);
  const [available, setAvailable] = useState(true);
  const [completed, setCompleted] = useState(false);
  useEffect(() => {
    const canvas = viewport.current;
    if (!canvas || plan.overview.length === 0) return;
    let globe: ReturnType<typeof mountMatchGlobe>;
    try {
      globe = mountMatchGlobe(canvas, [], {
        compactResults: true,
        sharedArchive: true,
        landingOverview: plan.dots,
      });
    } catch {
      setAvailable(false);
      return;
    }
    scene.current = globe;
    globe.shared?.filterPlayer(selection.current);
    const cancel = streamMatchPaths(plan.overview, ({ shots, processed }) => {
      globe.shared?.append(shots);
      if (shots.length) setPlotted((count) => count + shots.length);
      if (processed === plan.overview.length) setCompleted(true);
    });
    function unavailable(): void {
      setAvailable(false);
      cancel();
      scene.current?.dispose();
      scene.current = undefined;
    }
    canvas.addEventListener("webglcontextlost", unavailable);
    return () => {
      cancel();
      canvas.removeEventListener("webglcontextlost", unavailable);
      scene.current?.dispose();
      scene.current = undefined;
    };
  }, [plan]);
  useEffect(() => {
    const current = scene.current;
    current?.shared?.filterPlayer(selectedId);
    current?.clearOverlay();
    if (!current || !plan.dots) return;
    const paths = playerOverlayJobs(jobs, selectedId);
    if (!paths.length) return;
    return streamMatchPaths(paths, ({ shots }) => {
      current.appendOverlay(shots);
    });
  }, [jobs, plan.dots, selectedId]);

  return { viewport, scene, plotted, available, completed, dots: plan.dots };
}

function globeStatus(available: boolean, count: number, completed: boolean, plotted: number) {
  if (!available) return "3D view is unavailable. Open Shot details for the recorded scores.";
  if (count === 0) return "No shots were launched.";
  if (completed && plotted === 0)
    return "No trajectories could be recovered. Open Shot details for the recorded scores.";
  return undefined;
}

export default function SharedFinalGlobe({
  jobs,
  groupOnly = false,
  compact = false,
  selectedId,
  selectedName,
  clearSelection,
}: {
  jobs: SharedPathJob[];
  groupOnly?: boolean;
  compact?: boolean;
  selectedId: string | undefined;
  selectedName: string | undefined;
  clearSelection: () => void;
}): React.JSX.Element {
  const { viewport, scene, plotted, available, completed, dots } = useSharedGlobe(jobs, selectedId);
  const scope = globeTitle(selectedName, dots, groupOnly);
  const status = globeStatus(available, jobs.length, completed, plotted);
  return (
    <section
      className="shared-final-globe"
      aria-label="Match shot globe"
      data-shown-player={selectedId ?? ""}
      data-landing-overview={dots}
    >
      <GlobeHeading
        scope={scope}
        compact={compact}
        selected={Boolean(selectedId)}
        groupOnly={groupOnly}
        clearSelection={clearSelection}
      />
      <div
        className="match-globe-viewport"
        data-match-globe={status ? "unavailable" : "ready"}
        data-plotted={plotted}
        data-complete={completed}
      >
        {!status && (
          <canvas
            ref={viewport}
            tabIndex={0}
            aria-label="Interactive match globe. Drag or use arrow keys to rotate. Pinch, scroll, or use plus and minus to zoom."
            onKeyDown={(event) => {
              if (scene.current?.nudge(event.key)) event.preventDefault();
            }}
          />
        )}
        {status && (
          <p className="match-globe-status" role="status">
            {status}
          </p>
        )}
        <PlottingNotice completed={completed} available={available} count={jobs.length} />
      </div>
    </section>
  );
}

function GlobeHeading({
  scope,
  compact,
  selected,
  groupOnly,
  clearSelection,
}: {
  scope: string;
  compact: boolean;
  selected: boolean;
  groupOnly: boolean;
  clearSelection: () => void;
}) {
  if (compact && !selected) return null;
  return (
    <header>
      <h3>{scope}</h3>
      {selected && (
        <button className="secondary final-globe-reset" type="button" onClick={clearSelection}>
          {groupOnly ? "Group" : "Everyone"}
        </button>
      )}
    </header>
  );
}

function globeTitle(selectedName: string | undefined, dots: boolean, groupOnly: boolean): string {
  if (selectedName) return selectedName + "’s shots";
  return (groupOnly ? "Group" : "Everyone’s") + (dots ? " landings" : " shots");
}

function PlottingNotice({
  completed,
  available,
  count,
}: {
  completed: boolean;
  available: boolean;
  count: number;
}) {
  if (completed || !available || count === 0) return null;
  return (
    <p className="shared-final-loading" role="status">
      Plotting shots…
    </p>
  );
}
