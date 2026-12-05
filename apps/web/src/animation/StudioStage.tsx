/** A persistent interactive studio viewport with smooth film playback and direct drag-to-load. */
import { useEffect, useRef } from "react";
import { Vector3 } from "three";
import { connectViewerCamera } from "../../viewer/viewerCamera";
import { enableSlingDrag } from "../../viewer/slingDrag";
import type { CinematicAngle, CinematicRoute } from "../gopher/cinematicFlight";
import { mountStage, type StageInput } from "../gopher/gopherStage";
import { gameStageAsset } from "../gopher/stageAssets";

export type StudioAvailability = "loading" | "ready" | "unavailable";

export interface StudioScreenProps {
  input: StageInput;
  angle: CinematicAngle;
  speed: number;
  status: StudioAvailability;
  onStatus(value: StudioAvailability): void;
  onPower(value: number): void;
  onFinish(): void;
  onFlightRoute?(route: CinematicRoute): void;
}

const fixed = new Vector3();

export function StudioStage(props: StudioScreenProps): React.JSX.Element {
  const { launcher, scenery, costume } = props.input;
  const current = useRef(props);
  current.current = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  function showFullScreen(): void {
    const frame = screen.current;
    if (!frame || !document.fullscreenEnabled) return;
    const change =
      document.fullscreenElement === frame ? document.exitFullscreen() : frame.requestFullscreen();
    void change.catch((error: unknown) => {
      console.warn("Fullscreen unavailable", error);
    });
  }
  const veil = useRef<HTMLDivElement>(null);
  const chapter = useRef<HTMLOutputElement>(null);
  const progress = useRef<HTMLProgressElement>(null);

  useEffect(() => {
    const target = canvas.current;
    if (!target) return;
    current.current.onStatus("loading");
    let finished = false;
    let setDirected: ((enabled: boolean) => void) | undefined;
    let ready = false;
    function setReady(value: "ready" | "unavailable"): void {
      ready = value === "ready";
      current.current.onStatus(value);
    }
    try {
      return mountStage(target, current.current.input, () => current.current.input, setReady, {
        asset: gameStageAsset,
        angle: () => current.current.angle,
        flightRoute: (route) => {
          current.current.onFlightRoute?.(route);
        },
        speed: () => current.current.speed,
        guide(title, opacity, color) {
          if (veil.current) {
            veil.current.style.opacity = String(opacity);
            veil.current.style.backgroundColor = color;
          }
          if (chapter.current && chapter.current.value !== title) chapter.current.value = title;
          const directed = title !== "Launch" && title !== "";
          if (directed) target.dataset.directed = "true";
          else delete target.dataset.directed;
          setDirected?.(directed);
        },
        progress(value) {
          if (progress.current) progress.current.value = value;
          if (value < 1) finished = false;
          if (value < 1 || finished) return;
          finished = true;
          current.current.onFinish();
        },
        connect(camera, element, targets) {
          const orbit = connectViewerCamera(camera, element, false, () => undefined);
          setDirected = (directed) => {
            orbit.enabled = !directed;
          };
          let previousPower = 0;
          const clear = enableSlingDrag(camera, element, {
            targets: () => (ready && !current.current.input.presentation ? targets() : undefined),
            begin() {
              previousPower = current.current.input.power * 100;
              current.current.onPower(0);
            },
            draw(percent) {
              current.current.onPower(percent);
            },
            finish(commit) {
              if (!commit) current.current.onPower(previousPower);
            },
          });
          return {
            update(travel) {
              orbit.follow(current.current.input.presentation ? travel : fixed);
              orbit.update();
            },
            dispose() {
              clear();
              orbit.dispose();
            },
          };
        },
      });
    } catch (error) {
      console.warn("Could not start Animation Studio", error);
      setReady("unavailable");
      return;
    }
  }, [launcher, scenery, costume]);

  return (
    <div ref={screen} className="studio-screen" data-ready={props.status}>
      <canvas ref={canvas} tabIndex={0} aria-label="Interactive studio launch view" />
      <div ref={veil} className="studio-veil" aria-hidden="true" />
      {document.fullscreenEnabled && (
        <button className="secondary studio-expand" onClick={showFullScreen}>
          Full screen
        </button>
      )}
      {props.status !== "ready" && (
        <p role="status" className="studio-status">
          {props.status === "loading"
            ? "Preparing the set…"
            : "3D is unavailable. Check WebGL and the installed game assets."}
        </p>
      )}
      <div className="studio-timeline" hidden={!props.input.presentation}>
        <output ref={chapter} aria-label="Replay chapter" />
        <progress ref={progress} max={1} value={0} aria-label="Replay progress" />
      </div>
    </div>
  );
}
