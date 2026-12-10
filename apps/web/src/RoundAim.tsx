/** Edge-to-edge aiming scene with only the live shot controls overlaid. */
import { DestinationView } from "./DestinationView";
import { defaultPlaceDisplay, shownLocale, type PlaceDisplay } from "./placeDisplay";
import "./calibrationDialog.css";
import "./phoneMotionRecovery.css";
import { motionInterrupted } from "./phoneMotionStream";
import { useEffect, useMemo, useRef, useState } from "react";
import { mapBearingDegrees } from "./bearing";
import type { AimCalibrator } from "./aimCalibrator";
import { usePedestalNudge } from "./pedestalNudge";
import { useCompassPreference } from "./CompassToggle";
import { motionAccess, wrapHeading } from "./controls";
import { useCameraAttempt } from "./useCameraFeed";
import { effectiveCompassMode, type CompassMode, type CompassRules } from "./compassPolicy";
import { aimDirection, approximateAimEndpoint } from "./aimTrajectory";
import type { CompassReading } from "./gopher/groundCompass";
import { PermissionRecovery } from "./PermissionRecovery";
import { AimCompass } from "./AimCompass";
import { RoundStudyTools } from "./RoundStudyTools";
import { Slingshot } from "./Slingshot";
import { ShotFireButton } from "./ShotIntentControls";
import { launchers, type Place } from "./locations";
import { displayRange, requestedRange } from "./rangeIntent";
import { roundScenery } from "./roundAimPlan";
import { bestLauncherFor } from "./launcherSuggestion";
import { surfaceDistanceMeters } from "@gopher/engine";
import type { AimSceneSnapshot } from "./RoomRound";
import type { ShotMode } from "./roomControls";

export interface RoundAimProps {
  origin: Place;
  target: Place;
  /** When present, this is the only destination information the player sees while aiming. */
  triviaQuestion?: string | undefined;
  triviaReading?: boolean | undefined;
  round: number;
  /** Prepared with the real next setup, but not visible or interactive yet. */
  preparing?: boolean | undefined;
  rounds: number;
  launcherId: string;
  costumeId: string | undefined;
  compassRules: CompassRules;
  shotMode?: ShotMode | undefined;
  aimGlobe: "reveal" | "explore" | "off";
  heading: number;
  elevation: number;
  power: number;
  planning: boolean;
  planningMessage: string;
  motionEnabled: boolean;
  motionTracking: boolean;
  /** Live camera yaw only; a committed phone shot retains its own bearing. */
  phoneCameraHeading?: number | undefined;
  onCommitPull?: ((power: number) => void) | undefined;
  /** Preserve automatic loft when a phone or paired controller supplies the aim. */
  automaticLoft?: boolean | undefined;
  motionMessage: string;
  calibrator?: AimCalibrator | undefined;
  onLauncher: (id: string) => void;
  onHeading: (heading: number) => void;
  onElevation: (elevation: number) => void;
  onPower: (power: number) => void;
  onFire: (power: number) => void;
  onCaptureAimScene?: ((scene: AimSceneSnapshot) => void) | undefined;
  onMotion?: (() => void) | undefined;
  onMotionOff: () => void;
  /** The round starts from this player's own position. Anywhere else the scene is a panorama. */
  ownLocation: boolean;
  /** How much of each place to show; everything when absent. */
  display?: PlaceDisplay | undefined;
}

const whileAiming = <T,>(reading: boolean | undefined, value: T): T | undefined =>
  reading ? undefined : value;
function aimControls(props: RoundAimProps): RoundAimProps {
  return props.triviaReading ? { ...props, preparing: true } : props;
}
function motionError(message: string): string {
  return /^(Motion permission denied|Motion could not|Phone aiming needs HTTPS)/.test(message)
    ? message
    : "";
}
function RoundAimActions({
  props,
  distance,
  digging,
  onAim,
  load,
}: {
  props: RoundAimProps;
  distance: string;
  digging: boolean;
  load: { power: number };
  onAim: (heading: number, elevation: number) => void;
}): React.JSX.Element | null {
  if (props.preparing) return null;
  return (
    <div className="round-aim-actions">
      <AimCompass heading={props.heading} elevation={props.elevation} compactMotion onAim={onAim} />
      <ShotFireButton
        digging={digging}
        planning={props.planning}
        power={load.power}
        needsLoad
        distance={digging ? undefined : distance}
        onFire={props.onFire}
      />
    </div>
  );
}
function useRoundLoading(props: RoundAimProps) {
  const digging = props.elevation < 0;
  const [digLoad, setDigLoad] = useState(0);
  // Motion chooses the direction; both aiming styles still pull up to load a dig.
  return {
    digging,
    power: digging ? digLoad : props.power,
    onPower: digging ? setDigLoad : props.onPower,
  };
}
/**
 * Standard rounds start on the biggest slingshot that is not over 20x the target distance.
 * Trivia starts with a fixed range and offers all launchers. The first
 * render already uses it, so the 3D stage is built once with the right launcher instead of being
 * built with last round's and then rebuilt when the parent catches up.
 */
function useAutoLauncher(props: RoundAimProps, targetMeters: number | undefined): string {
  const choose = useRef(props.onLauncher);
  choose.current = props.onLauncher;
  const chosen = useRef(props.launcherId);
  chosen.current = props.launcherId;
  const best = targetMeters === undefined ? "planet" : bestLauncherFor(targetMeters).id;
  const settled = useRef(false);
  useEffect(() => {
    if (props.preparing) return;
    if (best !== chosen.current) choose.current(best);
    settled.current = true;
  }, [best, props.round, props.preparing]);
  return settled.current && !props.preparing ? props.launcherId : best;
}
function compassFor(
  props: RoundAimProps,
  mode: CompassMode,
  meters: number,
  trim: number,
): CompassReading | undefined {
  if (mode === "none") return undefined;
  const { point } = props.origin;
  const mapBearing =
    (mode === "map" || mode === "both") && props.elevation >= 0 && meters > 0
      ? mapBearingDegrees(point, approximateAimEndpoint(point, props.heading, meters))
      : props.heading;
  return { bearing: props.heading, elevation: props.elevation, mapBearing, show: mode, trim };
}
/** The pending pedestal trim, shown until confirmed or cancelled. */
function NudgeBar({
  adjusting,
  degrees,
  onConfirm,
  onCancel,
}: {
  adjusting: boolean;
  degrees: number;
  onConfirm: () => void;
  onCancel: () => void;
}): React.JSX.Element | null {
  if (!adjusting) return null;
  const turned = Math.abs(degrees) >= 0.5;
  return (
    <div className="nudge-bar" role="group" aria-label="Heading adjustment">
      <span>
        {turned
          ? `Compass turned ${Math.abs(degrees).toFixed(1)}° ${degrees > 0 ? "clockwise" : "counter-clockwise"}.`
          : "Drag the compass ring to adjust heading."}
      </span>
      <button type="button" disabled={!turned} onClick={onConfirm}>
        Confirm
      </button>
      <button type="button" className="secondary" onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}
/** The compass menu's phone-sensor switch; only phones with motion sensors have one. */
function phoneSwitch(raw: RoundAimProps): { on: boolean; toggle: () => void } | undefined {
  if (!raw.onMotion || motionAccess() === "none") return undefined;
  return { on: raw.motionEnabled, toggle: raw.motionEnabled ? raw.onMotionOff : raw.onMotion };
}
/** While the calibration screen is up, the camera behind it is released. */
function useRestWhileCalibrating(props: RoundAimProps) {
  const [calibrating, setCalibrating] = useState(false);
  const wanted = props.ownLocation && props.motionEnabled;
  const { stream: cameraStream } = useCameraAttempt(wanted && !calibrating && !props.preparing);
  const rest = calibrating ? { "data-calibrating": "" } : {};
  // The feed fills the screen, so the stage skips its scenery rather than load what is hidden.
  return { rest, setCalibrating, cameraStream, cameraBacked: Boolean(cameraStream) };
}
function useHeadingTrim(raw: RoundAimProps, compassMode: CompassMode) {
  const { calibrator } = raw;
  const nudge = usePedestalNudge(raw.motionTracking && compassMode !== "none" && !!calibrator);
  const pending = nudge.pending;

  function confirm(): void {
    if (!calibrator || Math.abs(pending) < 0.5) return;
    const { correction } = calibrator;
    calibrator.apply({
      ...correction,
      // Turning the podium clockwise puts north further round, which means a smaller heading.
      heading: wrapHeading(correction.heading - pending),
      at: Date.now(),
    });
    nudge.clear();
  }
  const menu = {
    calibrator: raw.motionTracking ? calibrator : undefined,
    phone: phoneSwitch(raw),
    onAdjust: nudge.begin,
  };
  return { nudge, pending, confirm, menu };
}
function MotionRecovery({ props }: { props: RoundAimProps }): React.JSX.Element | null {
  if (!props.onMotion || props.preparing || props.motionTracking || motionAccess() !== "ready")
    return null;
  const interrupted = props.motionMessage === motionInterrupted;
  if (!interrupted && !motionError(props.motionMessage)) return null;
  return (
    <div className="round-motion-recovery">
      <button type="button" className="secondary" onClick={props.onMotion}>
        Resume phone aiming
      </button>
      {!interrupted && (
        <PermissionRecovery
          capability="motion"
          issue={
            props.motionMessage.startsWith("Motion permission denied") ? "denied" : "no-reading"
          }
        />
      )}
    </div>
  );
}

const readingAttribute = (reading: boolean | undefined): true | undefined => reading || undefined;
export function RoundAim(props: RoundAimProps): React.JSX.Element {
  const { preferred, choose } = useCompassPreference();
  const compassMode = effectiveCompassMode(
    props.compassRules,
    preferred === "map" && !props.compassRules.map ? "heading" : preferred,
  );
  const { nudge, pending, confirm, menu } = useHeadingTrim(props, compassMode);
  const origin = props.origin.point;
  const target = props.target.point;
  const hidden = props.triviaQuestion !== undefined;
  const reading = props.triviaReading;
  const controls = aimControls(props);
  const targetMeters = useMemo(
    () => (hidden ? undefined : surfaceDistanceMeters(origin, target)),
    [origin, target, hidden],
  );
  const launcherId = useAutoLauncher(props, targetMeters);
  const launcher = launchers.find(({ id }) => id === launcherId) ?? launchers[0];
  const load = useRoundLoading(props);
  const { digging } = load;
  const { rest, setCalibrating, cameraStream, cameraBacked } = useRestWhileCalibrating(props);
  const meters = requestedRange(launcher.range, props.power);
  const automatic = props.motionTracking || props.automaticLoft === true;
  const aimArc = useMemo(
    () => aimDirection(meters, props.elevation, automatic),
    [meters, props.elevation, automatic],
  );
  const distance = displayRange(meters);
  const fire = (power: number): void => {
    props.onCaptureAimScene?.({
      round: props.round,
      power: power / 100,
      camera: cameraBacked,
      phone: props.motionTracking || props.phoneCameraHeading !== undefined,
    });
    props.onFire(power);
  };
  const screen = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!props.preparing) screen.current?.scrollIntoView({ block: "start" });
  }, [props.round, props.preparing]);
  const aim = (heading: number, elevation: number): void => {
    props.onHeading(heading);
    props.onElevation(elevation);
  };
  const status = whileAiming(reading, props.planningMessage || motionError(props.motionMessage));
  return (
    <section
      className="round-aim"
      aria-label="Aim the shot"
      ref={screen}
      {...rest}
      inert={controls.preparing}
      data-trivia-reading={readingAttribute(reading)}
      data-preparing={props.preparing || undefined}
    >
      <AimTarget {...controls} />
      <Slingshot
        launcherId={launcherId}
        costumeId={props.costumeId}
        sceneryId={roundScenery(props.round)}
        origin={props.origin.point}
        elevation={props.elevation}
        power={load.power}
        pullLabel={distance}
        aimArc={whileAiming(reading, aimArc)}
        digOnly={props.shotMode === "dig"}
        disabled={props.planning || controls.preparing === true}
        preparing={props.preparing}
        {...launchOrientation(props)}
        nudge={nudge}
        compass={whileAiming(reading, compassFor(props, compassMode, meters, pending))}
        cameraStream={cameraStream}
        cameraBacked={cameraBacked}
        onAim={aim}
        onPower={load.onPower}
        onCommitPull={props.onCommitPull}
        onLauncher={props.onLauncher}
        targetMeters={targetMeters}
        action={
          !nudge.adjusting && (
            <RoundAimActions
              props={{ ...controls, onFire: fire }}
              distance={distance}
              digging={digging}
              onAim={aim}
              load={load}
            />
          )
        }
      />
      <NudgeBar
        adjusting={nudge.adjusting}
        degrees={pending}
        onConfirm={confirm}
        onCancel={nudge.clear}
      />
      <RoundStudyTools
        props={controls}
        compassMode={compassMode}
        menu={menu}
        onCalibrating={(open) => {
          if (open) nudge.clear();
          setCalibrating(open);
        }}
        onChoose={(mode) => {
          nudge.clear();
          choose(mode);
        }}
      />
      <MotionRecovery props={controls} />
      {status && (
        <p className="round-aim-status" role="status">
          {status}
        </p>
      )}
    </section>
  );
}
function AimTarget(props: RoundAimProps): React.JSX.Element | null {
  if (props.preparing) return null;
  const { target: targetDetail, origin: originDetail } = props.display ?? defaultPlaceDisplay;
  const originLocale = shownLocale(props.origin, originDetail);
  const targetLocale =
    props.triviaQuestion === undefined ? shownLocale(props.target, targetDetail) : undefined;
  return (
    <header className="round-aim-target">
      <p>
        From {props.origin.name}
        {originLocale && <small className="place-locale"> · {originLocale}</small>}
      </p>
      {props.triviaQuestion !== undefined ? (
        <h2>{props.triviaQuestion}</h2>
      ) : targetDetail === "pano" ? (
        <DestinationView target={props.target} />
      ) : (
        <h2>{props.target.name}</h2>
      )}
      {targetLocale && <p className="place-locale">{targetLocale}</p>}
      <span>
        Round {props.round + 1}/{props.rounds}
      </span>
    </header>
  );
}
function launchOrientation({
  motionTracking,
  heading,
  elevation,
  phoneCameraHeading,
}: RoundAimProps) {
  return motionTracking || phoneCameraHeading !== undefined
    ? { worldHeading: heading, cameraHeading: phoneCameraHeading }
    : { manualDirection: { heading, elevation } };
}
