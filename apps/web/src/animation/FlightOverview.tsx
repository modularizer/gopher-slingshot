/** Post-flight map: see the whole cinematic trajectory from any useful viewing angle. */
import { useEffect, useId, useRef, useState } from "react";
import type { CinematicRoute } from "../gopher/cinematicFlight";
import { launchScenes, type LaunchSceneId } from "../gopher/launchScenes";
import { overviewChapters, type OverviewChapterId } from "./flightOverviewRoute";
import { mountFlightOverview, type FlightOverviewView } from "./flightOverviewScene";
import "./flightOverview.css";

interface FlightOverviewProps {
  route: CinematicRoute;
  scenery: LaunchSceneId;
  launcher: string;
  onClose: () => void;
}

function number(index: number): string {
  return String(index + 1).padStart(2, "0");
}

/** Inspect the exact authored launch-to-touchdown arc without reopening the replay. */
export default function FlightOverview({
  route,
  scenery,
  launcher,
  onClose,
}: FlightOverviewProps): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const map = useRef<FlightOverviewView | undefined>(undefined);
  const pins = useRef(new Map<OverviewChapterId, HTMLElement>());
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  const title = useId();
  const help = useId();
  const sceneName = launchScenes.find((entry) => entry.id === scenery)?.label ?? "Launch set";

  useEffect(() => {
    const node = dialog.current;
    if (!node || node.open) return;
    node.showModal();
    return () => {
      node.close();
    };
  }, []);
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let current: FlightOverviewView;
    try {
      current = mountFlightOverview(element, route, {
        scenery,
        launcher,
        labels: pins.current,
      });
    } catch (error) {
      console.warn("3D flight overview unavailable", error);
      setStatus("unavailable");
      return;
    }
    map.current = current;
    setStatus("ready");
    return () => {
      current.dispose();
      if (map.current === current) map.current = undefined;
    };
  }, [route, scenery, launcher]);

  return (
    <dialog
      ref={dialog}
      className="flight-overview"
      aria-labelledby={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="flight-overview-inner">
        <header className="flight-overview-head">
          <div>
            <p className="flight-overview-kicker">Animation Studio / Flight record</p>
            <h2 id={title}>Flight overview</h2>
            <p className="flight-overview-sub">
              {sceneName} <span aria-hidden="true">→</span>{" "}
              {route.impact === "building" ? "Rooftop impact" : "Ground impact"}
            </p>
          </div>
          <button className="flight-overview-close" type="button" onClick={onClose}>
            Back to studio
          </button>
        </header>
        <section className="flight-overview-map" aria-label="3D map and camera controls">
          <canvas
            ref={canvas}
            tabIndex={0}
            role="img"
            aria-label="Orbital map of the gopher's complete animated flight"
            aria-describedby={help}
          />
          <div className="flight-overview-pins" aria-hidden="true">
            {overviewChapters(route).map((chapter, index) => (
              <span
                ref={(element) => {
                  if (element) pins.current.set(chapter.id, element);
                  else pins.current.delete(chapter.id);
                }}
                key={chapter.id}
                className="flight-overview-pin"
                style={{ color: chapter.tone }}
              >
                {number(index)}
              </span>
            ))}
          </div>
          <div className="flight-overview-controls" aria-label="Map camera controls">
            <button
              type="button"
              aria-label="Zoom in"
              disabled={status !== "ready"}
              onClick={() => {
                map.current?.zoom(1.2);
              }}
            >
              +
            </button>
            <button
              type="button"
              aria-label="Zoom out"
              disabled={status !== "ready"}
              onClick={() => {
                map.current?.zoom(1 / 1.2);
              }}
            >
              −
            </button>
            <button
              type="button"
              disabled={status !== "ready"}
              onClick={() => {
                map.current?.reset();
              }}
            >
              Reset view
            </button>
          </div>
          {status !== "ready" && (
            <p className="flight-overview-status" role="status">
              {status === "loading"
                ? "Setting up the miniature…"
                : "3D unavailable on this device. The flight chapters are still listed below."}
            </p>
          )}
        </section>
        <p className="flight-overview-help" id={help}>
          Drag to orbit · scroll or pinch to zoom · right-drag, two fingers, or arrow keys to pan.
          The landscape is illustrative; the trail follows the replay.
        </p>
        <section aria-label="Flight chapters">
          <ol className="flight-overview-chapters">
            {overviewChapters(route).map((chapter, index) => (
              <li key={chapter.id}>
                <span style={{ color: chapter.tone }}>{number(index)}</span>
                {chapter.label}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </dialog>
  );
}
