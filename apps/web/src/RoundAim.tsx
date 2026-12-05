/** Edge-to-edge aiming scene with only the live shot controls overlaid. */
import { DestinationView } from "./DestinationView";
import { defaultPlaceDisplay, shownLocale, type PlaceDisplay } from "./placeDisplay";
import "./calibrationDialog.css";
import { useEffect, useRef, useState } from "react";
import { mapBearingDegrees } from "./bearing";
import type { AimCalibrator } from "./aimCalibrator";
import { usePedestalNudge } from "./pedestalNudge";
import { CompassMenu, useCompassPreference } from "./CompassToggle";
import { motionAccess, wrapHeading } from "./controls";
import { useCameraAttempt } from "./useCameraFeed";
import { effectiveCompassMode, type CompassMode, type CompassRules } from "./compassPolicy";
import type { AimTrajectory } from "./aimTrajectory";
import type { CompassReading } from "./gopher/groundCompass";
import { aimRequestKey, useAimTrajectory } from "./useAimTrajectory";
import { AimCompass } from "./AimCompass";
import { Slingshot } from "./Slingshot";
import { ShotFireButton } from "./ShotIntentControls";
import { launchers, type Place } from "./locations";
import { displayRange, requestedRange } from "./rangeIntent";
import { roundScenery } from "./roundAim";
import { bestLauncherFor } from "./launcherSuggestion";
import { surfaceDistanceMeters } from "@gopher/engine";

export interface RoundAimProps {
  origin: Place;
  target: Place;
  round: number;
  /** Prepared with the real next setup, but not visible or interactive yet. */
  preparing?: boolean | undefined;
  rounds: number;
  launcherId: string;
  costumeId: string | undefined;
  compassRules: CompassRules;
  heading: number;
  elevation: number;
  power: number;
  planning: boolean;
  planningMessage: string;
  motionEnabled: boolean;
  motionTracking: boolean;
  /** Preserve automatic loft when a phone or paired controller supplies the aim. */
  automaticLoft?: boolean | undefined;
  motionMessage: string;
  calibrator?: AimCalibrator | undefined;
  onLauncher: (id: string) => void;
  onHeading: (heading: number) => void;
  onElevation: (elevation: number) => void;
  onPower: (power: number) => void;
  onFire: (power: number) => void;
  onMotion: () => void;
  onMotionOff: () => void;
  /** Sensors are off by choice: aim by hand but keep the camera behind the scene. */
  phoneManual: boolean;
  /** The round starts from this player's own position. Anywhere else the scene is a panorama. */
  ownLocation: boolean;
  /** How much of each place to show; everything when absent. */
  display?: PlaceDisplay | undefined;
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
  load: { power: number; needsLoad: boolean };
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
        needsLoad={load.needsLoad}
        distance={distance}
        onFire={props.onFire}
      />
    </div>
  );
}

function useRoundLoading(props: RoundAimProps) {
  const digging = props.elevation < 0;
  const [digLoad, setDigLoad] = useState(0);
  const manualDig = digging && !props.motionTracking;
  return {
    digging,
    power: digging ? (manualDig ? digLoad : 30) : props.power,
    needsLoad: manualDig || !digging,
    onPower: manualDig ? setDigLoad : props.onPower,
  };
}

function flightSearch(props: RoundAimProps, launcher: (typeof launchers)[number], meters: number) {
  if (props.elevation < 0 || meters <= 0) return;
  return {
    origin: props.origin.point,
    launcher,
    heading: props.heading,
    meters,
    preferredElevation: props.motionTracking || props.automaticLoft ? undefined : props.elevation,
  };
}

function slingElevation(props: RoundAimProps, guide: AimTrajectory | undefined): number {
  // With the phone driving the aim, the launcher points exactly where the phone points.
  if (props.motionTracking) return props.elevation;
  return guide ? guide.elevation : props.elevation;
}

function adjustedLoft(
  search: ReturnType<typeof flightSearch>,
  guide: AimTrajectory | undefined,
): string {
  const pitch = search?.preferredElevation;
  if (!guide || pitch === undefined || guide.key !== aimRequestKey(search)) return "";
  if (Math.abs(guide.elevation - pitch) < 0.5) return "";
  return `This pull needs a ${guide.elevation.toFixed(0)}° arc. Pull less to keep your tilt.`;
}

/**
 * The solved flight and where it lands. The readout is that landing, never the nominal pull;
 * between solves it keeps the last exact landing rather than guessing.
 */
function useAimLanding(search: ReturnType<typeof flightSearch>) {
  const aimArc = useAimTrajectory(search);
  const held = useRef<AimTrajectory["landing"]>(undefined);
  if (!search) held.current = undefined;
  else if (aimArc?.landing && aimArc.key === aimRequestKey(search)) held.current = aimArc.landing;
  return { aimArc, landing: held.current };
}

/**
 * Each round starts on the biggest slingshot that is not over 20x the target distance. The first
 * render already uses it, so the 3D stage is built once with the right launcher instead of being
 * built with last round's and then rebuilt when the parent catches up.
 */
function useAutoLauncher(props: RoundAimProps, targetMeters: number): string {
  const choose = useRef(props.onLauncher);
  choose.current = props.onLauncher;
  const chosen = useRef(props.launcherId);
  chosen.current = props.launcherId;
  const best = bestLauncherFor(targetMeters).id;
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
  landing: AimTrajectory["landing"],
  trim: number,
): CompassReading | undefined {
  if (mode === "none") return undefined;
  // Before a shot is loaded there is no landing yet; a shot that goes nowhere flies the heading.
  const mapBearing = landing ? mapBearingDegrees(props.origin.point, landing.point) : props.heading;
  return { bearing: props.heading, elevation: props.elevation, mapBearing, show: mode, trim };
}

function CompassButtons({
  rules,
  mode,
  calibrator,
  phone,
  onCalibrating,
  onChoose,
}: {
  rules: CompassRules;
  mode: CompassMode;
  onCalibrating: (open: boolean) => void;
  calibrator: AimCalibrator | undefined;
  phone: { on: boolean; toggle: () => void } | undefined;
  onChoose: (mode: CompassMode) => void;
}): React.JSX.Element {
  return (
    <CompassMenu
      mode={mode}
      rules={rules}
      calibrator={calibrator}
      phone={phone}
      onCalibrating={onCalibrating}
      onChoose={onChoose}
    />
  );
}

/** The pending pedestal trim, shown until confirmed or cancelled. */
function NudgeBar({
  degrees,
  onConfirm,
  onCancel,
}: {
  degrees: number;
  onConfirm: () => void;
  onCancel: () => void;
}): React.JSX.Element | null {
  if (Math.abs(degrees) < 0.5) return null;
  return (
    <div className="nudge-bar" role="group" aria-label="Heading adjustment">
      <span>
        Compass turned {Math.abs(degrees).toFixed(1)}°{" "}
        {degrees > 0 ? "clockwise" : "counter-clockwise"}. Pink marks the old north.
      </span>
      <button type="button" onClick={onConfirm}>
        Confirm
      </button>
      <button type="button" className="secondary" onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}

/**
 * The pedestal trim: while a drag is pending the whole screen previews the turned heading and
 * firing waits; confirming folds it into the saved correction.
 */
/** The compass menu's phone-sensor switch; only phones with motion sensors have one. */
function phoneSwitch(raw: RoundAimProps): { on: boolean; toggle: () => void } | undefined {
  if (motionAccess() === "none") return undefined;
  return { on: raw.motionEnabled, toggle: raw.motionEnabled ? raw.onMotionOff : raw.onMotion };
}

/**
 * The camera shows behind the scene on a phone, whether it is aiming by sensor or by hand, but
 * only when shooting from the player's own position. Anywhere else the player is inside a panorama.
 */
function wantsCamera(props: RoundAimProps): boolean {
  if (!props.ownLocation) return false;
  return props.motionTracking || (props.phoneManual && motionAccess() !== "none");
}

/** While the calibration screen is up, the camera behind it is released. */
function useRestWhileCalibrating(props: RoundAimProps) {
  const [calibrating, setCalibrating] = useState(false);
  const wanted = wantsCamera(props);
  const { stream: cameraStream, available } = useCameraAttempt(
    wanted && !calibrating && !props.preparing,
  );
  const rest = calibrating ? { "data-calibrating": "" } : {};
  // The feed fills the screen, so the stage skips its scenery rather than load what is hidden.
  return { rest, setCalibrating, cameraStream, cameraBacked: wanted && available };
}

function useHeadingTrim(raw: RoundAimProps, compassMode: CompassMode) {
  const { calibrator } = raw;
  const nudge = usePedestalNudge(raw.motionTracking && compassMode !== "none" && !!calibrator);
  const pending = nudge.pending;
  const props: RoundAimProps = {
    ...raw,
    planning: raw.planning || Math.abs(pending) >= 0.5,
  };
  function confirm(): void {
    if (!calibrator) return;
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
    calibrator: raw.motionEnabled ? calibrator : undefined,
    phone: phoneSwitch(raw),
  };
  return { props, nudge, pending, confirm, menu };
}

export function RoundAim(raw: RoundAimProps): React.JSX.Element {
  const { preferred, choose } = useCompassPreference();
  const compassMode = effectiveCompassMode(raw.compassRules, preferred);
  const { props, nudge, pending, confirm, menu } = useHeadingTrim(raw, compassMode);
  const targetMeters = surfaceDistanceMeters(props.origin.point, props.target.point);
  const launcherId = useAutoLauncher(props, targetMeters);
  const launcher = launchers.find(({ id }) => id === launcherId) ?? launchers[0];
  const load = useRoundLoading(props);
  const { digging } = load;
  const { rest, setCalibrating, cameraStream, cameraBacked } = useRestWhileCalibrating(props);
  const meters = requestedRange(launcher.range, props.power);
  const search = flightSearch(props, launcher, meters);
  const { aimArc, landing } = useAimLanding(search);
  const distance = displayRange(landing?.meters ?? meters);
  const screen = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!props.preparing) screen.current?.scrollIntoView({ block: "start" });
  }, [props.round, props.preparing]);
  const aim = (heading: number, elevation: number): void => {
    props.onHeading(heading);
    props.onElevation(elevation);
  };
  const status =
    props.planningMessage || motionError(props.motionMessage) || adjustedLoft(search, aimArc);
  return (
    <section
      className="round-aim"
      aria-label="Aim the shot"
      ref={screen}
      {...rest}
      inert={props.preparing}
      data-preparing={props.preparing || undefined}
    >
      <AimTarget {...props} />
      <Slingshot
        launcherId={launcherId}
        costumeId={props.costumeId}
        sceneryId={roundScenery(props.round)}
        origin={props.origin.point}
        elevation={slingElevation(props, aimArc)}
        power={load.power}
        pullLabel={distance}
        aimArc={aimArc}
        disabled={props.planning || props.preparing === true}
        preparing={props.preparing}
        {...launchOrientation(props)}
        nudge={nudge}
        compass={compassFor(props, compassMode, landing, pending)}
        cameraStream={cameraStream}
        cameraBacked={cameraBacked}
        onAim={aim}
        onPower={load.onPower}
        onLauncher={props.onLauncher}
        targetMeters={targetMeters}
        action={
          <RoundAimActions
            props={props}
            distance={distance}
            digging={digging}
            onAim={aim}
            load={load}
          />
        }
      />
      <NudgeBar degrees={pending} onConfirm={confirm} onCancel={nudge.clear} />
      <CompassButtons
        rules={props.compassRules}
        mode={compassMode}
        {...menu}
        onCalibrating={setCalibrating}
        onChoose={choose}
      />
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
  const targetLocale = shownLocale(props.target, targetDetail);
  return (
    <header className="round-aim-target">
      <p>
        From {props.origin.name}
        {originLocale && <small className="place-locale"> · {originLocale}</small>}
      </p>
      {targetDetail === "pano" ? (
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

function launchOrientation({ motionTracking, heading, elevation }: RoundAimProps) {
  return motionTracking ? { worldHeading: heading } : { manualDirection: { heading, elevation } };
}
