/** Lazy WebGL surface with visible readiness, static fallback, and reduced motion support. */
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { mountStage, stageInvalidateEvent, type StageInput } from "./gopherStage";
import type { GeoPoint } from "@gopher/engine";
import { launchStagePhoto, type ScenePhoto, useMapillaryAccess } from "../mapillaryPhotos";
import type { ReplayPhotoCredit } from "./replayArrivalPhoto";
import { PhotoCredit } from "../MapillarySettings";
import { defaultLaunchScene } from "./launchScenes";

import { useLaunchView } from "./useLaunchView";

export type GopherSceneProps = Omit<
  StageInput,
  "reducedMotion" | "launchViewing" | "photo" | "onArrivalPhoto" | "bare"
> & {
  origin?: GeoPoint | undefined;
  cameraStream?: MediaStream | undefined;
  /** A camera feed is (or is about to be) the background: build no scenery behind it. */
  cameraBacked?: boolean | undefined;
};
/** Whether a camera feed is, or is about to be, behind the stage. */
function feedBehind(props: GopherSceneProps, bare: boolean): boolean {
  return bare || props.cameraStream !== undefined;
}
function useStagePhoto(origin: GeoPoint | undefined, bare: boolean) {
  const { generation } = useMapillaryAccess();
  const [credit, setCredit] = useState<ScenePhoto>();
  const latitude = origin?.latitudeDeg;
  const longitude = origin?.longitudeDeg;
  const photo = useMemo(() => {
    if (bare || latitude === undefined || longitude === undefined) return undefined;
    return { load: () => launchStagePhoto({ latitude, longitude }), show: setCredit };
  }, [latitude, longitude, generation, bare]);
  return { photo, credit, setCredit };
}
export default function GopherScene(props: GopherSceneProps): React.JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null);
  const viewing = useLaunchView();
  const viewInput = viewing.input;
  const [status, setStatus] = useState<"loading" | "ready" | "recovering" | "unavailable">(
    "loading",
  );
  const [canvasVersion, setCanvasVersion] = useState(0);
  const current = useRef(props);
  current.current = props;
  const bare = props.cameraBacked === true;
  // Behind a camera feed the panorama would be invisible, and its lookup would send the
  // player's own position to a photo service for nothing.
  const { photo, credit, setCredit } = useStagePhoto(props.origin, bare);
  const [arrival, setArrival] = useState<ReplayPhotoCredit>();
  const { launcher, costume, presentation, scenery = defaultLaunchScene } = props;
  useEffect(() => {
    if (!canvas.current) return;
    let retry: number | undefined;
    function cancelRetry(): void {
      window.clearTimeout(retry);
      retry = undefined;
    }
    function mark(next: "ready" | "unavailable", graphicsLost = false): void {
      cancelRetry();
      if (next === "unavailable" && graphicsLost && !presentation && canvasVersion < 2) {
        setStatus("recovering");
        // Give the browser time to restore this context. If it cannot, use a fresh canvas.
        retry = window.setTimeout(() => {
          setCanvasVersion(canvasVersion + 1);
        }, 1400);
        return;
      }
      setStatus(next);
      if (next === "unavailable") current.current.onPlaybackEnd?.();
    }
    setStatus("loading");
    setCredit(undefined);
    setArrival(undefined);
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    try {
      const dispose = mountStage(
        canvas.current,
        {
          ...current.current,
          photo,
          bare,
          onArrivalPhoto: setArrival,
          launchViewing: viewInput.current,
          cameraFeed: feedBehind(current.current, bare),
          reducedMotion: media.matches,
        },
        () => ({
          ...current.current,
          onArrivalPhoto: setArrival,
          cameraFeed: feedBehind(current.current, bare),
          launchViewing: viewInput.current,
          reducedMotion: media.matches,
        }),
        mark,
      );
      return () => {
        cancelRetry();
        dispose();
      };
    } catch (error) {
      console.warn("WebGL scene unavailable", error);
      mark("unavailable", true);
      return cancelRetry;
    }
  }, [costume, launcher, presentation, scenery, viewInput, photo, bare, canvasVersion]);
  const invalidate = useStageInvalidation(canvas, props);
  const aiming = showAimControls(status, presentation);
  return (
    <div
      className="gopher-webgl"
      data-scene={status}
      data-launcher={launcher}
      data-costume={costume}
      data-scenery={scenery}
      data-mode={presentation?.mode ?? "aim"}
      data-compass={props.compass ? "ground" : undefined}
    >
      <CameraFeed stream={props.cameraStream} />
      <canvas key={canvasVersion} ref={canvas} aria-hidden="true" />
      <ReplayCredit arrival={arrival} launch={credit} />
      {aiming && <AimViews props={props} viewing={viewing} invalidate={invalidate} />}
      <SceneStatus status={status} />
    </div>
  );
}

function AimViews({
  props,
  viewing,
  invalidate,
}: {
  props: GopherSceneProps;
  viewing: ReturnType<typeof useLaunchView>;
  invalidate: () => void;
}): React.JSX.Element {
  const lockedDig =
    props.cameraBacked === true && props.cameraHeading !== undefined && props.elevation < 0;
  if (!props.manualAim && !lockedDig)
    return <LaunchAngleControls viewing={viewing} invalidate={invalidate} />;
  return (
    <div className="launch-angle-controls">
      <span
        className="launch-angle-inset launch-angle-fixed"
        role="img"
        aria-label={
          lockedDig ? "Locked dig side view" : "Live side view, perpendicular to your aim"
        }
      >
        {lockedDig ? `${Math.round(-props.elevation).toString()}° down` : "Side"}
      </span>
    </div>
  );
}

function SceneStatus({ status }: { status: string }): React.JSX.Element | null {
  if (status !== "recovering" && status !== "unavailable") return null;
  return (
    <small className="scene-status">
      {status === "recovering" ? "Restoring 3D…" : "3D couldn’t start"}
    </small>
  );
}

function showAimControls(status: string, presentation: StageInput["presentation"]): boolean {
  return status === "ready" && presentation === undefined;
}

function useStageInvalidation(
  canvas: RefObject<HTMLCanvasElement | null>,
  props: GopherSceneProps,
): () => void {
  const {
    power,
    elevation,
    holding,
    worldHeading,
    cameraHeading,
    manualAim,
    compass,
    aimArc,
    inlineDigPreview,
    cameraStream,
    preparing,
  } = props;
  function invalidate(): void {
    canvas.current?.dispatchEvent(new Event(stageInvalidateEvent));
  }
  useEffect(invalidate, [
    power,
    preparing,
    elevation,
    holding,
    worldHeading,
    cameraHeading,
    manualAim?.heading,
    manualAim?.elevation,
    manualAim?.zoom,
    compass?.bearing,
    compass?.elevation,
    compass?.show,
    compass?.mapBearing,
    compass?.trim,
    aimArc,
    inlineDigPreview,
    cameraStream,
  ]);
  return invalidate;
}

function CameraFeed({ stream }: { stream: MediaStream | undefined }): React.JSX.Element | null {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = video.current;
    if (!element || !stream) return;
    element.srcObject = stream;
    const play = (): void => {
      if (!document.hidden) void element.play().catch(() => undefined);
    };
    document.addEventListener("visibilitychange", play);
    window.addEventListener("pageshow", play);
    play();
    return () => {
      document.removeEventListener("visibilitychange", play);
      window.removeEventListener("pageshow", play);
      element.srcObject = null;
    };
  }, [stream]);
  if (!stream) return null;
  return <video ref={video} className="camera-feed" muted playsInline autoPlay />;
}

function ReplayCredit({
  arrival,
  launch,
}: {
  arrival: ReplayPhotoCredit | undefined;
  launch: ScenePhoto | undefined;
}): React.JSX.Element {
  if (arrival?.kind === "terrain")
    return (
      <small className="mapillary-credit">{arrival.backdrop.label} · representative terrain</small>
    );
  return (
    <PhotoCredit
      photo={arrival?.photo ?? launch}
      distance={arrival?.distance}
      reportUrl={arrival?.reportUrl}
    />
  );
}

function LaunchAngleControls({
  viewing,
  invalidate,
}: {
  viewing: ReturnType<typeof useLaunchView>;
  invalidate: () => void;
}): React.JSX.Element {
  return (
    <div
      className="launch-angle-controls"
      onPointerDown={(event) => {
        event.stopPropagation();
      }}
      onPointerUp={(event) => {
        event.stopPropagation();
      }}
      onPointerCancel={(event) => {
        event.stopPropagation();
      }}
    >
      <button
        type="button"
        className="launch-angle-inset"
        aria-label="Swap launch camera views"
        title="Swap launch camera views"
        onClick={() => {
          viewing.swap();
          invalidate();
        }}
      >
        <span data-inset-label aria-hidden="true">
          Top
        </span>
        <span aria-hidden="true">⇄</span>
      </button>
      {(viewing.hasTilt || viewing.canEnable) && viewing.manual && (
        <button
          type="button"
          className="launch-tilt-enable"
          onClick={() => {
            void viewing.enable();
          }}
        >
          Use phone tilt
        </button>
      )}
      {viewing.status && (
        <output className="launch-tilt-status" aria-live="polite">
          {viewing.status}
        </output>
      )}
    </div>
  );
}
