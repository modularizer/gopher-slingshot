/** Replayable local 3D release preview shown above the authoritative shot trajectory. */
import type { GeoPoint } from "@gopher/engine";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { LaunchPresentation } from "./launchPresentation";
import { useLaunchScene } from "./LaunchScenePicker";
import { useCostume } from "./CostumePicker";
import { gameStageAsset } from "./stageAssets";
import { prepareReplayGag } from "../sponsors/optionalReplayGags";
import type { ReplayCameo } from "../sponsors/cameoSchedule";
import { allowOptionalGag } from "../sponsors/gagBudget";

export const GopherScene = lazy(() => import("./GopherScene"));

export function LaunchPreview({
  shot,
  origin,
  costumeId,
  onResult,
  onReplay,
  roundLabel,
  onCameo,
  actions,
}: {
  shot: LaunchPresentation;
  origin?: GeoPoint | undefined;
  costumeId?: string | undefined;
  onResult: () => void;
  onReplay?: (() => void) | undefined;
  roundLabel?: React.ReactNode;
  onCameo?: ((id: ReplayCameo) => void) | undefined;
  actions?: React.ReactNode;
}): React.JSX.Element {
  const preferredCostume = useCostume();
  const costume = costumeId ?? preferredCostume;
  const preferred = useLaunchScene();
  const scenery = shot.scenery ?? preferred;
  const [replay, setReplay] = useState(0);
  const [finished, setFinished] = useState(false);
  const standardReplay = useMemo(() => (shot.cameo ? { ...shot, cameo: undefined } : shot), [shot]);
  const figure = useRef<HTMLElement>(null);
  const { cameo, fallbackCameo } = shot;
  useEffect(() => {
    if (
      cameo &&
      !finished &&
      replay === 0 &&
      allowOptionalGag(matchMedia("(prefers-reduced-motion: reduce)").matches)
    ) {
      void prepareReplayGag(cameo);
      if (fallbackCameo) void prepareReplayGag(fallbackCameo);
    }
  }, [cameo, fallbackCameo, finished, replay]);
  useEffect(() => {
    if (replay > 0) figure.current?.scrollIntoView({ block: "nearest" });
  }, [replay]);
  return (
    <figure className="launch-preview" ref={figure}>
      {!finished && (
        <div
          className="scene-frame replay-scene-frame"
          role="group"
          aria-label={
            shot.mode === "tunnel" ? "3D digging animation" : "3D slingshot launch animation"
          }
        >
          <div className="replay-poster" role="status">
            <img src={gameStageAsset("launch-scenes/" + scenery + ".webp")} alt="" />
            <span className="scene-status">Preparing replay…</span>
          </div>
          <Suspense fallback={null}>
            <GopherScene
              key={replay}
              scenery={scenery}
              origin={origin}
              launcher={shot.launcher}
              elevation={shot.elevation}
              costume={costume}
              power={shot.power}
              holding={false}
              presentation={replay === 0 ? shot : standardReplay}
              onReplayCameo={onCameo}
              onPlaybackEnd={() => {
                setFinished(true);
                onResult();
              }}
            />
          </Suspense>
        </div>
      )}
      <figcaption className="replay-actions">
        {roundLabel}
        {finished ? (
          <button
            type="button"
            className="secondary"
            onClick={() => {
              onReplay?.();
              setFinished(false);
              setReplay((n) => n + 1);
            }}
          >
            Watch replay
          </button>
        ) : (
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setFinished(true);
              onResult();
            }}
          >
            Skip to results
          </button>
        )}
        {actions}
      </figcaption>
    </figure>
  );
}
