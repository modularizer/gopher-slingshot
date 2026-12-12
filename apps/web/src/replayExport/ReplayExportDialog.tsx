/** Render and save the real round replay while leaving the rest of the room alone. */
import { lazy, Suspense, useId, useLayoutEffect, useRef, useState } from "react";
import { useCostume } from "../gopher/CostumePicker";
import { useLaunchScene } from "../gopher/LaunchScenePicker";
import { equippedOutfit } from "../playerProgress/rewards";
import { useReplayVideo } from "./useReplayVideo";
import type { ReplayExportRequest } from "./replayExportPort";
import "./replayExport.css";

const GopherScene = lazy(() => import("../gopher/GopherScene"));

export default function ReplayExportDialog({
  request,
  close,
}: {
  request: ReplayExportRequest;
  close: () => void;
}): React.JSX.Element {
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [attempt, setAttempt] = useState(0);
  useLayoutEffect(() => {
    const element = dialog.current;
    const previous = document.activeElement;
    if (element && !element.open) element.showModal();
    return () => {
      if (element?.open) element.close();
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="replay-export"
      aria-labelledby={title}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <header>
        <h2 id={title}>Replay video</h2>
        <button type="button" className="secondary" aria-label="Close video export" onClick={close}>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" />
          </svg>
        </button>
      </header>
      <VideoJob
        key={attempt}
        request={request}
        retry={() => {
          setAttempt((n) => n + 1);
        }}
      />
    </dialog>
  );
}

function VideoJob({
  request,
  retry,
}: {
  request: ReplayExportRequest;
  retry: () => void;
}): React.JSX.Element {
  const video = useReplayVideo();
  const view = useRef<HTMLDivElement>(null);
  const costume = useCostume();
  const scenery = useLaunchScene();
  const { shot } = request;
  const { state } = video;
  if (state.phase === "error") {
    return (
      <>
        <p role="status">{state.message}</p>
        <button type="button" className="secondary" onClick={retry}>
          Try again
        </button>
      </>
    );
  }
  if (state.phase === "ready") {
    return (
      <>
        <video
          src={state.url}
          controls
          playsInline
          preload="metadata"
          aria-label="Exported replay preview"
        />
        <footer>
          <small>Video only. No microphone or room audio.</small>
          <a
            href={state.url}
            className="replay-export-download"
            download={`gopher-round-${request.round.toString()}.${state.video.extension}`}
          >
            Save video
          </a>
        </footer>
      </>
    );
  }
  return (
    <>
      <div className="replay-export-stage" ref={view}>
        <Suspense fallback={null}>
          <GopherScene
            scenery={shot.scenery ?? scenery}
            origin={request.origin}
            launcher={shot.launcher}
            elevation={shot.elevation}
            costume={request.costume ?? costume}
            outfit={equippedOutfit()}
            power={shot.power}
            holding={false}
            presentation={shot}
            animateForExport
            onPlaybackTiming={video.timing}
            onPlaybackEnd={video.finish}
            onReplayFrame={(canvas) => {
              const credit = view.current?.querySelector(".mapillary-credit")?.textContent ?? "";
              video.frame(canvas, credit);
            }}
          />
        </Suspense>
      </div>
      <footer>
        <p role="status">{recordingLabel(state.phase, video.remaining)}</p>
      </footer>
    </>
  );
}

function recordingLabel(
  phase: "loading" | "recording" | "finishing",
  seconds: number | undefined,
): string {
  if (phase === "loading") return "Preparing the replay…";
  if (phase === "finishing") return "Finishing the video…";
  return seconds ? `Recording replay · ${seconds.toString()}s left` : "Recording replay…";
}
