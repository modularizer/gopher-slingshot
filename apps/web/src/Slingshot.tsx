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
): [string, string | null] {
  if (digging) {
    if (!manualDig) return ["DIG THROUGH EARTH", null];
    const label = holding ? "Release to lock" : loaded ? "Ready to dig" : "Pull up to load";
    return [label.toUpperCase(), loaded && !holding ? null : label];
  }
  return [holding ? "RELEASE TO LOCK" : "", holding || loaded ? amount : null];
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
  const fallbackDraw = power * (0.66 + 0.73 * Math.sin((elevation * Math.PI) / 180));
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
  const [fallbackTitle, hud] = pullHud(digging, holding, amount, power > 0, manualDig);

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
        style={interaction.style}
      >
        <svg viewBox="0 0 340 300" className="aim-fallback" aria-hidden="true">
          <defs>
            <linearGradient id="wood" x1="0" x2="1">
              <stop stopColor="#a96836" />
              <stop offset=".5" stopColor="#d29c54" />
              <stop offset="1" stopColor="#855123" />
            </linearGradient>
          </defs>
          <ellipse cx="170" cy="287" rx="132" ry="12" fill="#102319" opacity=".45" />
          <path
            d="M170 274 L170 131 L107 67 M170 131 L235 67"
            stroke="#694521"
            strokeWidth="29"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M170 270 L170 131 L107 67 M170 131 L235 67"
            stroke="url(#wood)"
            strokeWidth="19"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={`M107 65 L128 ${(140 + fallbackDraw).toString()} M212 ${(140 + fallbackDraw).toString()} L235 65`}
            stroke="#f1d68d"
            strokeWidth="8"
            fill="none"
            strokeLinecap="round"
          />
          <g
            transform={`translate(170 ${(101 + fallbackDraw).toString()}) scale(${(1 + power / 450).toString()})`}
          >
            <path
              d="M-40 35 Q-32 49 0 50 Q32 49 40 35"
              fill="#916649"
              stroke="#62442c"
              strokeWidth="4"
            />
            <ellipse
              cx="0"
              cy="25"
              rx="23"
              ry="24"
              fill="#b68558"
              stroke="#62442c"
              strokeWidth="2"
            />
            <path
              d="M-40 35 Q-35 42 -24 43 M40 35 Q35 42 24 43"
              fill="none"
              stroke="#f1d68d"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <ellipse
              cx="0"
              cy="7"
              rx="28"
              ry="23"
              fill="#a7744e"
              stroke="#62442c"
              strokeWidth="2"
            />
            <ellipse cx="-16" cy="-12" rx="13" ry="15" fill="#a7744e" />
            <ellipse cx="16" cy="-12" rx="13" ry="15" fill="#a7744e" />
            <ellipse cx="-16" cy="-12" rx="7" ry="8" fill="#e5ac9b" />
            <ellipse cx="16" cy="-12" rx="7" ry="8" fill="#e5ac9b" />
            <ellipse cx="0" cy="12" rx="16" ry="12" fill="#ead7ad" />
            <circle cx="-10" cy="2" r="4" fill="#1c221a" />
            <circle cx="10" cy="2" r="4" fill="#1c221a" />
            <ellipse cx="0" cy="12" rx="5" ry="4" fill="#e18d92" />
            <path d="M-12 18 Q0 26 12 18" stroke="#6f4834" strokeWidth="2" fill="none" />
            <path
              d="M-24 13 L-43 9 M24 13 L43 9 M-24 18 L-42 23 M24 18 L42 23"
              stroke="#eed6ae"
              strokeWidth="1.8"
            />
          </g>
          <text x="170" y="22" textAnchor="middle" fill="#d5ebd9" fontSize="17" fontWeight="700">
            {fallbackTitle}
          </text>
          <text x="170" y="296" textAnchor="middle" fill="#d5ebd9" fontSize="11">
            {digging ? "" : hud}
          </text>
        </svg>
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
        {canDrag && <SlingGrip digging={digging} holding={holding} />}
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
