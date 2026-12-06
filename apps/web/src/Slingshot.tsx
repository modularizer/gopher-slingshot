/** Aiming-only slingshot: drag to load, release to keep the selected distance. */
import type { GeoPoint } from "@gopher/engine";
import { Suspense } from "react";
import { GopherScene } from "./gopher/LaunchPreview";
import { clampPull, launchModeElevationDegrees, useSlingGesture } from "./useSlingGesture";
import type { usePedestalNudge } from "./pedestalNudge";
import type { AimTrajectory } from "./aimTrajectory";
import type { CompassReading } from "./gopher/groundCompass";
import type { ManualAim } from "./gopher/manualAimCamera";
import type { LaunchSceneId } from "./gopher/launchScenes";
import { LauncherNudge } from "./LauncherNudge";
import { SlingGrip } from "./SlingGrip";
import { useCostume } from "./gopher/CostumePicker";
import { gameStageAsset } from "./gopher/stageAssets";
import "./aimRenderFallback.css";

interface Props {
  launcherId: string;
  costumeId?: string | undefined;
  sceneryId: LaunchSceneId;
  origin?: GeoPoint | undefined;
  action: React.ReactNode;
  compass?: CompassReading | undefined;
  worldHeading?: number | undefined;
  cameraHeading?: number | undefined;
  cameraStream?: MediaStream | undefined;
  /** A live camera fills the background, so no scenery or panorama is loaded behind it. */
  cameraBacked?: boolean | undefined;
  manualDirection?: Omit<ManualAim, "zoom"> | undefined;
  onAim: (heading: number, elevation: number) => void;
  power: number;
  elevation: number;
  onPower: (power: number) => void;
  onCommitPull?: ((power: number) => void) | undefined;
  onLauncher: (id: string) => void;
  /** Surface distance to the target; hides slingshots far too short or long for it. */
  targetMeters?: number | undefined;
  disabled?: boolean;
  preparing?: boolean | undefined;
  pullLabel?: string | undefined;
  aimArc?: AimTrajectory | undefined;
  /** Heading trim is only active after it is explicitly selected in the compass menu. */
  nudge?: ReturnType<typeof usePedestalNudge> | undefined;
}
function pullHud(
  digging: boolean,
  holding: boolean,
  amount: string,
  loaded: boolean,
  manualDig: boolean,
): string | null {
  if (digging) {
    if (!manualDig || (loaded && !holding)) return null;
    return holding ? "Release to lock" : "Pull up to load";
  }
  return holding || loaded ? amount : null;
}

/** A cheap studio render of the real rig, never an approximation of its geometry. */
function AimRenderFallback({ holding }: { holding: boolean }) {
  return (
    <div className="aim-render-fallback" data-holding={holding} aria-hidden="true">
      <img src={gameStageAsset("guide/aim-stage.webp")} alt="" draggable={false} />
    </div>
  );
}

function DistancePill({
  label,
  holding,
}: {
  label: string | null;
  holding: boolean;
}): React.JSX.Element | null {
  return label ? (
    <span className="pull-hud" data-holding={holding} aria-live={holding ? "off" : "polite"}>
      {label}
    </span>
  ) : null;
}

function stageInteraction(
  direction: Props["manualDirection"],
  canDrag: boolean,
  zoom: number,
  digging: boolean,
) {
  const interactive = Boolean(direction) || canDrag;
  const pull = digging
    ? "Drag the gopher up to load a dig."
    : "Drag the gopher down to load an air shot.";
  return {
    label: direction
      ? `Drag scenery to aim. ${pull} Scroll to zoom.`
      : "Slingshot preview. Drag to set the landing distance.",
    tabIndex: canDrag ? 0 : undefined,
    style: {
      userSelect: "none",
      cursor: interactive ? "grab" : "default",
      touchAction: interactive ? "none" : "auto",
    } satisfies React.CSSProperties,
    manualAim: direction ? { ...direction, zoom } : undefined,
  };
}

function slingInput(disabled: boolean, elevation: number, manual: boolean, adjusting: boolean) {
  const digging = elevation < 0;
  const manualDig = digging && manual;
  const pullDisabled = disabled || adjusting;
  return { digging, manualDig, pullDisabled, canDrag: !pullDisabled && (!digging || manualDig) };
}

export function Slingshot({
  launcherId,
  preparing,
  costumeId,
  sceneryId: scenery,
  origin,
  action,
  compass,
  worldHeading,
  cameraHeading,
  cameraStream,
  cameraBacked,
  manualDirection,
  onAim,
  power,
  elevation,
  onPower,
  onCommitPull,
  onLauncher,
  targetMeters,
  disabled = false,
  pullLabel,
  aimArc,
  nudge,
}: Props): React.JSX.Element {
  const preferredCostume = useCostume();
  const costume = costumeId ?? preferredCostume;
  const { digging, manualDig, pullDisabled, canDrag } = slingInput(
    disabled,
    elevation,
    Boolean(manualDirection),
    Boolean(nudge?.adjusting),
  );
  const gesture = useSlingGesture({
    power,
    digging,
    disabled: pullDisabled,
    manual: manualDirection,
    onPower,
    onCommitPull,
    onAim,
    onLaunchMode: manualDirection
      ? () => {
          onAim(manualDirection.heading, launchModeElevationDegrees);
        }
      : undefined,
  });
  const { holding, zoom } = gesture;
  const interaction = stageInteraction(manualDirection, canDrag, zoom, digging);
  const amount = pullLabel ?? `${Math.round(power).toString()}%`;
  const hud = pullHud(digging, holding, amount, power > 0, manualDig);
  const fallbackPull = String(power * (digging ? -0.19 : 0.19)) + "px";

  return (
    <div className="slingshot-control" data-loading={holding}>
      <div
        className="scene-frame aim-scene"
        role="group"
        aria-label={interaction.label}
        tabIndex={interaction.tabIndex}
        onKeyDown={(event) => {
          if (!canDrag || event.target !== event.currentTarget) return;
          if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
          event.preventDefault();
          const next = clampPull(power + (event.key === "ArrowUp" ? 2 : -2));
          onPower(next);
          onCommitPull?.(next);
        }}
        onWheel={(event) => {
          if (manualDirection) gesture.changeZoom(event.deltaY);
        }}
        onContextMenu={(event) => {
          if (manualDirection) event.preventDefault();
        }}
        onPointerDown={(event) => {
          if (nudge?.adjusting) nudge.start(event);
          else gesture.start(event);
        }}
        onPointerMove={(event) => {
          if (!nudge?.move(event)) gesture.move(event);
        }}
        onPointerUp={(event) => {
          if (nudge?.end(event)) return;
          gesture.move(event);
          gesture.finish(event.pointerId, true);
        }}
        onPointerCancel={(event) => {
          if (nudge?.end(event)) return;
          gesture.finish(event.pointerId, false);
        }}
        onLostPointerCapture={(event) => {
          if (nudge?.end(event)) return;
          gesture.finish(event.pointerId, false);
        }}
        onDragStart={(event) => {
          event.preventDefault();
        }}
        style={
          {
            ...interaction.style,
            "--aim-poster-pull": fallbackPull,
          } as React.CSSProperties
        }
      >
        <AimRenderFallback holding={holding} />
        <Suspense fallback={null}>
          <GopherScene
            key={launcherId + ":" + costume + ":" + scenery}
            scenery={scenery}
            preparing={preparing}
            origin={origin}
            launcher={launcherId}
            elevation={elevation}
            costume={costume}
            power={power / 100}
            holding={holding}
            presentation={undefined}
            manualAim={interaction.manualAim}
            compass={compass}
            worldHeading={worldHeading}
            cameraHeading={cameraHeading}
            cameraStream={cameraStream}
            cameraBacked={cameraBacked}
            aimArc={aimArc}
          />
        </Suspense>
        {canDrag && <SlingGrip digging={digging} holding={holding} unloaded={power <= 0} />}
        <DistancePill label={hud} holding={holding} />
      </div>
      {action}
      <LauncherNudge
        launcherId={launcherId}
        power={power}
        targetMeters={targetMeters}
        holding={holding}
        onChange={onLauncher}
      />
    </div>
  );
}
