/** Room lobby, active rounds, spectator view and completed score. */
import type { ArchivedShot } from "./matchHistory";
import { RoomProfileProvider } from "./playerProgress/RoomProfileProvider";
import type { ChooseSpecial } from "./playerProgress/BadgeShelf";
import { lobbyWardrobeAllocation } from "./roomCostumes";
import { useRoundAssetWarmup } from "./useRoundAssetWarmup";
import type { AimCalibrator } from "./aimCalibrator";
import { displayedRoomPhase } from "./finishedRoomLobby";
import type { SabotageCommand } from "./roomSabotage";
import type { AppealCommand } from "./roomAppeals";
import type { RoomState } from "./room";
import type { RoomView } from "./roomView";
import { AimCalibration } from "./AimCalibration";
import { SettingsWell } from "./SettingsWell";
import { LaunchOriginPicker } from "./LaunchOriginPicker";
import { findMode, places } from "./locations";
import { ownsLocation } from "./roomEach";
import { RoomStandingsHUD } from "./RoomStandingsHUD";
import { LargeRoomNamePrompt } from "./LargeRoomNamePrompt";
import { coursePackReady } from "./roomPackRequirement";
import { LobbyPackControls } from "./creatorPacks/RoomPackControls";
import { RoomLobby, type LobbyPlayOptions } from "./RoomLobby";
import { LobbyPermissionPrompt } from "./LobbyPermissionPrompt";
import { RoomLobbySettings } from "./RoomLobbySettings";
import { maskedPublicRoom } from "./publicLaunchPrivacy";
import { motionAccess } from "./controls";
import { gameOf } from "./games";
import { LobbyCameraContext } from "./useCameraFeed";
import type { useLobbyDevices } from "./useLobbyDevices";
import { usesDeviceOrigin } from "./lobbyDevicePolicy";
import { validOriginId } from "./launchOrigins";
import { RoomInvite } from "./RoomInvite";
import { SoloContext } from "./soloContext";
import { lazy, Suspense, useContext } from "react";

const RoomRound = lazy(async () => ({ default: (await import("./RoomRound")).RoomRound }));

interface Props {
  state: RoomState;
  readMatchShots?: (() => readonly ArchivedShot[]) | undefined;
  waitingForHost?: boolean;
  name: string;
  connectionWarning?: React.ReactNode;
  onName: (name: string) => void;
  view: RoomView;
  launcherId: string;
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
  reference: number;
  onReference: (bearing: number) => void;
  onCalibrate: () => void;
  calibrator: AimCalibrator;
  onSettings: (state: RoomState) => void;
  onObserve: (observing: boolean) => void;
  onCostume: (id: string) => void;
  onStart: () => void;
  lobbyStartDeadline: () => number | undefined;
  onLauncher: (launcherId: string) => void;
  onHeading: (heading: number) => void;
  onElevation: (elevation: number) => void;
  onPower: (power: number) => void;
  onFire: (power: number) => void;
  onPersonalOrigin: (id: string) => void;
  /** Where this player is (detected or chosen), if known. */
  personalOrigin?: string | undefined;
  onMotion?: (() => void) | undefined;
  onMotionOff: () => void;
  lobbyDevices: ReturnType<typeof useLobbyDevices>;
  playOptions: LobbyPlayOptions;
  phoneMode: boolean;
  onReveal: () => void;
  onNext: () => void;
  onTriviaReplay: (replay: number) => void;
  onReviewReady: (ready: boolean) => void;
  court?: ((round: number, command: AppealCommand) => boolean) | undefined;
  courtSolo?: boolean | undefined;
  onSabotage?: ((command: SabotageCommand) => void) | undefined;
}
/** Where this player shoots from, or shares from in an everyone's-locations game. */
function PersonalOrigin(props: Props): React.JSX.Element | null {
  const shares = usesDeviceOrigin(gameOf(props.state).origins);
  if (!shares || !props.view.origin) return null;
  const ids = findMode(props.state.modeId)?.ids ?? [];
  return (
    <LaunchOriginPicker
      id={props.personalOrigin ?? props.view.origin.id}
      available={places.filter(({ id }) => ids.includes(id))}
      sharing={maskedPublicRoom(props.state.code) ? undefined : "shot"}
      inlinePresets
      allowDeviceLocation={false}
      onChange={props.onPersonalOrigin}
    />
  );
}
function LobbyAimSettings(props: Props): React.JSX.Element {
  const phoneAiming = Boolean(props.onMotion) && motionAccess() !== "none";
  const personal = usesDeviceOrigin(gameOf(props.state).origins);
  return (
    <>
      <SettingsWell title="Aiming on this device" icon="aim">
        <p className="settings-summary">
          {phoneAiming ? props.motionMessage : "Drag the scene to aim."}
        </p>
        {props.motionEnabled && (
          <AimCalibration
            bearing={props.reference}
            onBearing={props.onReference}
            onCalibrate={props.onCalibrate}
          />
        )}
      </SettingsWell>
      <SettingsWell title="Your launch location" icon="pin">
        {personal && props.view.origin ? (
          <PersonalOrigin {...props} />
        ) : (
          <p className="settings-summary">
            {personal
              ? "Your launch location isn’t set yet."
              : "This course supplies the launch location."}
          </p>
        )}
      </SettingsWell>
    </>
  );
}

/** Invite and settings only exist outside a round; a round screen never scrolls. */
function RoomMembers({
  state,
  actions,
}: Pick<Props, "state"> & { actions?: React.ReactNode }): React.JSX.Element {
  return <RoomInvite key={state.code} code={state.code} game={gameOf(state)} actions={actions} />;
}

function chooseLobbyCharacter({
  state,
  view,
  onCostume,
}: Pick<Props, "state" | "view" | "onCostume">): ChooseSpecial | undefined {
  const { me } = view;
  if (!me || state.phase !== "lobby") return;
  return (id) => {
    if (me.spectator) return "spectating";
    if (lobbyWardrobeAllocation(state.players, me.id, state.costumeSharing).occupied.has(id))
      return "taken";
    onCostume(id);
    return "chosen";
  };
}

function blockedByPack(state: RoomState, self: string | undefined): boolean {
  return !coursePackReady(state) || (!!state.courseRequirement && self !== state.hostId);
}

function LobbySection(props: Props): React.JSX.Element {
  const solo = useContext(SoloContext);
  const { state, view, waitingForHost = false } = props;
  const personalCamera = Boolean(props.lobbyDevices.camera.stream);
  const settings = !waitingForHost && (
    <RoomLobbySettings
      state={state}
      onSettings={props.onSettings}
      permissions={props.lobbyDevices.permissions}
    >
      <LobbyAimSettings {...props} />
    </RoomLobbySettings>
  );
  return (
    <>
      {!solo && (
        <RoomMembers
          state={state}
          actions={
            <>
              {settings}
              <LobbyPackControls state={state} />
            </>
          }
        />
      )}
      {waitingForHost && <p role="status">Waiting for the host to reopen the lobby.</p>}
      <RoomLobby
        connectionWarning={props.connectionWarning}
        state={state}
        connecting={waitingForHost}
        name={props.name}
        onName={props.onName}
        me={view.me}
        onSettings={props.onSettings}
        onCostume={props.onCostume}
        onObserve={props.onObserve}
        onStart={props.onStart}
        startDeadline={props.lobbyStartDeadline()}
        personalOrigin={props.personalOrigin}
        personalCamera={personalCamera}
        deviceSetup={!waitingForHost && <LobbyDeviceAction {...props} />}
        playOptions={waitingForHost ? undefined : props.playOptions}
        stageSettings={solo ? settings : undefined}
        phoneMotion={props.phoneMode}
        compactDeviceSetup={props.lobbyDevices.requiredReady}
        setupBlocked={props.lobbyDevices.blocked || blockedByPack(state, view.me?.id)}
      />
    </>
  );
}

function playerProfileProps(props: Props) {
  return {
    state: props.state,
    localId: props.view.me?.id,
    chooseSpecial: chooseLobbyCharacter(props),
  };
}

export function RoomPanel(props: Props): React.JSX.Element {
  const { state, view } = props;
  const personalCamera = Boolean(props.lobbyDevices.camera.stream);
  useRoundAssetWarmup(state, view.me, props.personalOrigin, undefined, personalCamera);

  const playing = state.phase === "aim" || state.phase === "reveal";
  const phase = displayedRoomPhase(state.phase, props.waitingForHost);
  const inLobby = phase === "lobby";
  return (
    <RoomProfileProvider {...playerProfileProps(props)}>
      <LobbyCameraContext.Provider value={props.lobbyDevices.camera}>
        <section className="panel" data-game-phase={phase}>
          <ActiveRoomStandings state={state} me={view.me} />
          {inLobby && <LobbySection {...props} />}
          {!playing && !inLobby && <RoomMembers state={state} />}
          <RoomNameGate {...props} />
          {playing && view.target && view.origin && (
            <Suspense fallback={<p role="status">Opening the slingshot…</p>}>
              <RoomRound
                state={state}
                readMatchShots={props.readMatchShots}
                origin={view.origin}
                target={view.target}
                me={view.me}
                myShotSent={view.myShotSent}
                launcherId={props.launcherId}
                heading={props.heading}
                elevation={props.elevation}
                power={props.power}
                planning={props.planning}
                planningMessage={props.planningMessage}
                motionEnabled={props.motionEnabled}
                motionTracking={props.motionTracking}
                phoneCameraHeading={props.phoneCameraHeading}
                onCommitPull={props.onCommitPull}
                automaticLoft={props.automaticLoft}
                motionMessage={props.motionMessage}
                calibrator={props.calibrator}
                personalOrigin={props.personalOrigin}
                ownLocation={
                  props.phoneMode &&
                  usesDeviceOrigin(gameOf(state).origins) &&
                  ownsLocation(view.origin.id, props.personalOrigin)
                }
                showResults={view.showResults}
                onLauncher={props.onLauncher}
                onHeading={props.onHeading}
                onElevation={props.onElevation}
                onPower={props.onPower}
                onFire={props.onFire}
                onMotion={props.onMotion}
                onMotionOff={props.onMotionOff}
                onReveal={props.onReveal}
                onNextRound={props.onNext}
                onTriviaReplay={props.onTriviaReplay}
                onReviewReady={props.onReviewReady}
                court={props.court}
                courtSolo={props.courtSolo}
                onSabotage={props.onSabotage}
              />
            </Suspense>
          )}
        </section>
      </LobbyCameraContext.Provider>
    </RoomProfileProvider>
  );
}

function RoomNameGate({ state, view, waitingForHost, name, onName }: Props) {
  if (!view.me || waitingForHost) return null;
  return (
    <LargeRoomNamePrompt key={state.code} state={state} me={view.me} name={name} onName={onName} />
  );
}

function manualOriginFallback({ state, view, personalOrigin }: Props) {
  const origins = gameOf(state).origins;
  if (view.me?.spectator !== false || !usesDeviceOrigin(origins) || validOriginId(personalOrigin))
    return;
  if (origins === "each" && validOriginId(view.me.locationId)) return;
  return view.origin;
}

function LobbyDeviceAction(props: Props) {
  const fallback =
    !props.lobbyDevices.mobile && props.lobbyDevices.locationFailed
      ? manualOriginFallback(props)
      : undefined;
  return (
    <>
      <LobbyPermissionPrompt devices={props.lobbyDevices} />
      {fallback && (
        <button
          type="button"
          className="secondary"
          onClick={() => {
            props.onPersonalOrigin(fallback.id);
          }}
        >
          Use {fallback.name} instead
        </button>
      )}
    </>
  );
}

function ActiveRoomStandings({
  state,
  me,
}: {
  state: RoomState;
  me: RoomView["me"];
}): React.JSX.Element | null {
  return state.phase === "aim" ? <RoomStandingsHUD state={state} localId={me?.id} /> : null;
}
