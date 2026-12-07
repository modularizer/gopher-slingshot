/** Compact, incrementally plotted multiplayer recap; no separate globe per player. */
import { useEffect, useRef, useState } from "react";
import { mountMatchGlobe } from "./matchGlobeScene";
import { streamMatchPaths } from "./sharedMatchPathStream";
import type { SharedPathJob } from "./sharedMatchPaths";
import "./matchGlobe.css";

function useSharedGlobe(jobs: SharedPathJob[], selectedId: string | undefined) {
  const viewport = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof mountMatchGlobe>>(undefined);
  const selection = useRef(selectedId);
  selection.current = selectedId;
  const [plotted, setPlotted] = useState(0);
  const [available, setAvailable] = useState(true);
  const [completed, setCompleted] = useState(false);
  useEffect(() => {
    const canvas = viewport.current;
    if (!canvas || jobs.length === 0) return;
    let globe: ReturnType<typeof mountMatchGlobe>;
    try {
      globe = mountMatchGlobe(canvas, [], { compactResults: true, sharedArchive: true });
    } catch {
      setAvailable(false);
      return;
    }
    scene.current = globe;
    globe.shared?.filterPlayer(selection.current);
    const cancel = streamMatchPaths(jobs, ({ shots, processed }) => {
      globe.shared?.append(shots);
      if (shots.length) setPlotted((count) => count + shots.length);
      if (processed === jobs.length) setCompleted(true);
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
  }, [jobs]);
  useEffect(() => {
    scene.current?.shared?.filterPlayer(selectedId);
  }, [selectedId]);

  return { viewport, scene, plotted, available, completed };
}

function globeStatus(available: boolean, count: number, completed: boolean, plotted: number) {
  if (!available) return "3D view is unavailable. Shot details are below.";
  if (count === 0) return "No shots were launched.";
  if (completed && plotted === 0)
    return "No trajectories could be recovered. Shot details are below.";
  return undefined;
}

export default function SharedFinalGlobe({
  jobs,
  selectedId,
  selectedName,
  clearSelection,
}: {
  jobs: SharedPathJob[];
  selectedId: string | undefined;
  selectedName: string | undefined;
  clearSelection: () => void;
}): React.JSX.Element {
  const { viewport, scene, plotted, available, completed } = useSharedGlobe(jobs, selectedId);
  const scope = selectedName ? selectedName + "’s shots" : "Everyone’s shots";
  const status = globeStatus(available, jobs.length, completed, plotted);
  return (
    <section
      className="shared-final-globe"
      aria-label="Match shot globe"
      data-shown-player={selectedId ?? ""}
    >
      <header>
        <h3>{scope}</h3>
        {selectedId && (
          <button className="secondary final-globe-reset" type="button" onClick={clearSelection}>
            Everyone
          </button>
        )}
      </header>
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
        {!completed && available && jobs.length > 0 && (
          <p className="shared-final-loading" role="status">
            Plotting shots…
          </p>
        )}
      </div>
      <p className="shared-final-globe-key">
        Drag to rotate · Pinch or scroll to zoom · Dashes are digs
      </p>
    </section>
  );
}
