/** Replayable local 3D release preview shown above the authoritative shot trajectory. */
import type { GeoPoint } from "@gopher/engine";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { LaunchPresentation } from "./launchPresentation";
import { useLaunchScene } from "./LaunchScenePicker";
import { useCostume } from "./CostumePicker";
import { gameStageAsset } from "./stageAssets";
import { prepareReplayGag } from "../sponsors/optionalReplayGags";
import type { ReplayCameo, ReplayCameoLane } from "../sponsors/cameoSchedule";
import { AdvanceCountdownButton } from "../AdvanceCountdownButton";
import { allowOptionalGag } from "../sponsors/gagBudget";

import { equippedOutfit } from "../playerProgress/rewards";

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
  fullPlayback,
}: {
  shot: LaunchPresentation;
  origin?: GeoPoint | undefined;
  costumeId?: string | undefined;
  onResult: () => void;
  onReplay?: (() => void) | undefined;
  roundLabel?: React.ReactNode;
  onCameo?: ((id: ReplayCameo, lane: ReplayCameoLane) => void) | undefined;
  actions?: React.ReactNode;
  fullPlayback?: boolean;
}): React.JSX.Element {
  const preferredCostume = useCostume();
  const costume = costumeId ?? preferredCostume;
  const preferred = useLaunchScene();
  const scenery = shot.scenery ?? preferred;
  const [replay, setReplay] = useState(0);
  const [finished, setFinished] = useState(false);
  const [clock, setClock] = useState<{ remainingMs: number; durationMs: number }>();
  const standardReplay = useMemo(
    () => ({
      ...shot,
      cameo: undefined,
      bullseye: undefined,
      fallbackCameo: undefined,
      builtInCameo: undefined,
      journeyCameo: undefined,
    }),
    [shot],
  );
  const figure = useRef<HTMLElement>(null);
  const { cameo, fallbackCameo, journeyCameo } = shot;
  useEffect(() => {
    if (
      finished ||
      replay !== 0 ||
      !allowOptionalGag(matchMedia("(prefers-reduced-motion: reduce)").matches)
    )
      return;
    for (const id of new Set([cameo, fallbackCameo, journeyCameo])) {
      if (id) void prepareReplayGag(id);
    }
  }, [cameo, fallbackCameo, journeyCameo, finished, replay]);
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
              outfit={equippedOutfit()}
              power={shot.power}
              holding={false}
              presentation={replay === 0 ? shot : standardReplay}
              onReplayCameo={onCameo}
              onPlaybackTiming={(remainingMs, durationMs) => {
                setClock({ remainingMs, durationMs });
              }}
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
              setClock(undefined);
              setFinished(false);
              setReplay((n) => n + 1);
            }}
          >
            Watch replay
          </button>
        ) : !fullPlayback ? (
          <AdvanceCountdownButton
            className="secondary"
            label="Skip to results"
            remainingMs={clock?.remainingMs}
            durationMs={clock?.durationMs}
            onClick={() => {
              setFinished(true);
              onResult();
            }}
          />
        ) : null}
        {actions}
      </figcaption>
    </figure>
  );
}
