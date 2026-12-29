/** Multiplayer game code and checks. */
import { useCallback, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { HomeButton } from "./HomeButton";
import { canReopenFinishedLobby, finishedHomeAction, showDeviceSetup } from "./finishedRoomLobby";
import { createRoomShotArchive } from "./matchHistory";
import { loadRoomScoring } from "./loadRoomScoring";
import { useRoomCourt } from "./useRoomCourt";
import { finalCourtroom } from "./CourtroomAppeal";
import { useFinishedRoomRecap } from "./useFinishedRoomRecap";
import { usePendingWardrobe } from "./usePendingWardrobe";
import { MobileSetupScreen } from "./LobbyPermissionPrompt";
import { RoomPanel } from "./RoomPanel";
import { skipMeshVoice } from "./scoreMeshTopology";
import { RoomComms } from "./textChat/RoomComms";
import { canFireRoom } from "./roomAimEligibility";
import { ConnectingLobby } from "./ConnectingLobby";
import { useControllerReceiver } from "./PhoneControllerSession";
import { setLaunchPrivacy } from "./publicLaunchPrivacy";
import { RoomConnectionWarning } from "./RoomConnectionWarning";
import { FinalResultsPending, RoomConnectionStatus, hasJoinedRoom } from "./RoomConnectionStatus";
import { roomView } from "./roomView";
import { launchers } from "./locations";
import { startingLauncher } from "./roundAimPlan";
import { pullAfterLauncherSwitch } from "./launcherSuggestion";
import { turnHasEnded } from "./turnTiming";
import { useFlightPlanner } from "./useFlightPlanner";
import { useLobbyPlayMode } from "./useLobbyPlayMode";
import { restrictElevation } from "./roomControls";
import { useRoomGame } from "./useRoomGame";
import { useShareLocation } from "./useShareLocation";
import { useRoomAimDirection } from "./useRoomAimDirection";
import { useCourseSeed } from "./useCourseSeed";
import { useRoomDeviceSetup } from "./useRoomDeviceSetup";
import { useLobbyReadiness } from "./useLobbyReadiness";
import { playerLaunchOrigin, useRoomAimResume, useSaveRoomAim, useRoomPull } from "./roomAimResume";
import { localPeerId } from "./peer";
import { canContinueEarly, type RoomState } from "./room";
import { roomPackBus } from "./creatorPacks/roomPackBus";
import { RoomAux } from "./creatorPacks/RoomPackControls";
import type { RoomEventBody } from "./roomLog";
import { startLobbyGame } from "./creatorPacks/startAcceptedCourse";
import { RoomConnection } from "./roomConnection";
import { roomPlayerName } from "./roomNames";
import { persistRoomName, storedRoomName, wireRoomName } from "./roomName";
import { playAgainFor } from "./publicLobby";
import {
  publicLobbyMarker,
  noteRoundFired,
  noteMatchRestart,
  roundMarker,
  usePlayMilestones,
  localPlaying,
} from "./telemetry/playSignals";
import { activeMatchPresence } from "./activeMatchPresence";
import { useMatchHandoff } from "./useMatchHandoff";
import { storeRoomPick } from "./gopher/costumeHistory";
import { usePlayedRoomCostume } from "./usePlayedRoomCostume";
import {
  FinishedRoomReview,
  roomIsFull,
  usesLegacySeed,
  type MultiplayerProps,
} from "./multiplayerSupport";
export function Multiplayer({
  code,
  home,
  game,
  rules,
  watchOnly,
  launch,
  seed,
  solo,
  fresh,
}: MultiplayerProps): React.JSX.Element {
  const [id] = useState(localPeerId);
  const packBus = useMemo(roomPackBus, [code, id]);
  const [name, setName] = useState(storedRoomName);
  const nameRef = useRef(name);
  const archive = useMemo(() => createRoomShotArchive(code, id, solo), [code, id, solo]);
  const resume = useRoomAimResume(code, id);
  const [personalOrigin, setPersonalOrigin] = useState<string | undefined>(resume.personalOrigin);
  const personalOriginRef = useRef(personalOrigin);
  personalOriginRef.current = personalOrigin;
  const [state, setState] = useState<RoomState | null>(null);
  const recap = useFinishedRoomRecap(archive, state);
  const { finished, capture, waitingForHost } = recap;
  const connectionRef = useRef<RoomConnection | null>(null);
  const court = useRoomCourt(state, id, connectionRef);
  const [connection, setConnection] = useState("Connecting to room…");
  const [canRetry, setCanRetry] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const cancelLocation = useRef<() => void>(() => undefined);
  const mode = useLobbyPlayMode({
    game,
    state,
    fresh,
    legacySeed: usesLegacySeed(seed, game),
    publish,
    onCityMode: () => cancelLocation.current(),
  });
  const direction = useRoomAimDirection(resume, state, mode.phone);
  const { aim, heading, elevation, automaticLoft, onHeading, onElevation, receive } = direction;
  const [submittedRound, setSubmittedRound] = useState<number | null>(null);
  const view = useMemo(
    () => (state ? roomView(state, id, submittedRound, personalOrigin) : null),
    [state, id, submittedRound, personalOrigin],
  );
  usePlayMilestones(state, id, localPlaying(view, solo), view, solo);
  const {
    devices: lobbyDevices,
    mayJoin,
    tutorial,
  } = useRoomDeviceSetup({
    state,
    view,
    ...mode.setup,
    watchOnly,
    personalOrigin,
    chooseOrigin: setPersonalOrigin,
    aim,
  });
  cancelLocation.current = lobbyDevices.cancelLocation;
  const initialRoom = useRoomGame(state, mode.setup.game, rules);
  useEffect(() => {
    const room = new RoomConnection({
      code,
      watchOnly,
      solo,
      launch,
      id,
      name: wireRoomName(nameRef.current),
      packBus,
      mayJoin: (known) => mayJoin.current(known),
      tutorialOpen: () => tutorial.current,
      initialRoom: (room) => initialRoom.current(room),
      onState(next) {
        archive.record(next, personalOriginRef.current);
        capture(next);
        setState(next);
      },
      onStatus(message, retry = false) {
        setConnection(message);
        setCanRetry(retry);
      },
    });
    connectionRef.current = room;
    const pagehide = (event: PageTransitionEvent): void => {
      if (!event.persisted) room.pageHidden();
    };
    window.addEventListener("pagehide", pagehide);
    return () => {
      window.removeEventListener("pagehide", pagehide);
      room.close();
      connectionRef.current = null;
    };
  }, [
    archive,
    attempt,
    capture,
    code,
    id,
    initialRoom,
    launch,
    mayJoin,
    packBus,
    solo,
    tutorial,
    watchOnly,
  ]);
  useMatchHandoff(state, id, () => {
    setState(null);
    setAttempt((value) => value + 1);
  });
  const sendRoom = useCallback((body: RoomEventBody) => {
    connectionRef.current?.send(body);
  }, []);
  const retryRoom = (): void => connectionRef.current?.retryDiscovery();
  function rename(next: string): void {
    setName(next);
    nameRef.current = next;
    persistRoomName(next);
    connectionRef.current?.rename(wireRoomName(next));
  }
  function publish(next: RoomState): void {
    connectionRef.current?.settings(next);
  }
  const takeSeed = useCourseSeed(seed);
  useShareLocation(state, id, personalOrigin, (body) => connectionRef.current?.send(body));
  const [chosenLauncher, setLauncherId] = useState<string | undefined>(resume.launcherId);
  const launcherId = chosenLauncher ?? startingLauncher(state?.modeId);
  const [power, setPower] = useRoomPull(state, resume);
  useSaveRoomAim(code, id, state, {
    launcherId: chosenLauncher,
    heading,
    elevation,
    power,
    locked: direction.locked,
    personalOrigin,
  });
  const planner = useFlightPlanner();
  usePlayedRoomCostume(state?.phase, view);
  useLobbyReadiness(state, view, personalOrigin, lobbyDevices.blocked, connectionRef, attempt);
  const previewCostume = usePendingWardrobe(state, view, connectionRef);
  async function fire(
    pullPower: number,
    direction: { heading: number; elevation: number },
    preferManualElevation: boolean,
  ): Promise<void> {
    if (!state || !view?.origin || !canFireRoom(state, view, submittedRound)) return;
    const launcher = launchers.find(({ id }) => id === launcherId);
    if (!launcher) return;
    const [launchInput, sendScoredShot] = await Promise.all([
      planner.prepare(
        { origin: view.origin.point, launcher, heading: direction.heading },
        restrictElevation(state.shotMode, direction.elevation),
        pullPower,
        preferManualElevation,
      ),
      loadRoomScoring(setConnection),
    ]);
    if (!launchInput || turnHasEnded(state.turnEndsAt, Date.now())) return;
    const sent = sendScoredShot(connectionRef.current, state, id, {
      launcherId,
      azimuthDeg: direction.heading,
      elevationDeg: launchInput.elevation,
      power: launchInput.power / 100,
      ...playerLaunchOrigin(state, personalOrigin),
    });
    if (!sent) return;
    noteRoundFired(state.round, localPlaying(view, solo), solo);
    setSubmittedRound(state.round);
  }
  useControllerReceiver((input) => {
    if (!mode.personal || view?.me?.spectator !== false) return;
    if (input.kind === "origin") {
      if (input.launchPrivacy) setLaunchPrivacy(input.launchPrivacy);
      setPersonalOrigin(input.originId);
      return;
    }
    const {
      heading: nextHeading,
      elevation: nextElevation,
      power: nextPower,
      fire: shouldFire,
    } = input;
    receive({ heading: nextHeading, elevation: nextElevation });
    setPower(nextPower);
    if (shouldFire) void fire(nextPower, { heading: nextHeading, elevation: nextElevation }, false);
  });
  function dismissRecap(): void {
    recap.dismiss();
    setSubmittedRound(null);
  }
  function returnToLobby(): void {
    dismissRecap();
    if (canReopenFinishedLobby(state, id)) connectionRef.current?.send({ kind: "reset" });
  }
  const homeControl = (
    <HomeButton
      home={home}
      onReturnToLobby={finishedHomeAction(Boolean(finished), returnToLobby)}
    />
  );
  const comms = <RoomComms state={state} selfId={id} disabled={skipMeshVoice(code, solo)} />;
  if (finished)
    return (
      <>
        {homeControl}
        {comms}
        <Suspense fallback={<FinalResultsPending />}>
          <FinishedRoomReview
            match={finished}
            live={state}
            localId={id}
            playAgain={playAgainFor(state, () => {
              noteMatchRestart(localPlaying(view, solo), solo);
              dismissRecap();
              connectionRef.current?.send({ kind: "reset" });
              connectionRef.current?.start(false);
            })}
            close={returnToLobby}
            courtroom={finalCourtroom(state, finished.state.matchId, id, court)}
          />
        </Suspense>
      </>
    );
  if (showDeviceSetup(lobbyDevices.blocked, waitingForHost))
    return (
      <>
        {homeControl}
        <MobileSetupScreen devices={lobbyDevices} options={mode.picker(view?.me)} />
      </>
    );
  return (
    <>
      {homeControl}
      {comms}
      <main
        data-optional-room-ready={hasJoinedRoom(view)}
        data-public-waiting={publicLobbyMarker(state, localPlaying(view))}
        data-active-match={activeMatchPresence(state, id)}
        data-telemetry-round={roundMarker(state, localPlaying(view))}
      >
        <RoomConnectionStatus
          code={code}
          connection={connection}
          active={Boolean(state)}
          watchOnly={watchOnly}
          lobby={
            <ConnectingLobby
              id={id}
              code={code}
              name={name}
              onName={rename}
              onCostume={previewCostume}
              devices={lobbyDevices}
            />
          }
          name={name}
          current={roomPlayerName(state, id)}
          onName={rename}
          canRetry={canRetry}
          onRetry={retryRoom}
        />
        {roomIsFull(state, view) && <p role="status">This room is full.</p>}
        {state && view && (
          <RoomAux bus={packBus} id={id} send={sendRoom} solo={solo}>
            <RoomPanel
              connectionWarning={
                <RoomConnectionWarning
                  visible={canRetry}
                  message={connection}
                  onRetry={retryRoom}
                />
              }
              state={state}
              readMatchShots={archive.shots}
              waitingForHost={waitingForHost}
              view={view}
              lobbyDevices={lobbyDevices}
              playOptions={mode.lobbyOptions(view.me)}
              phoneMode={mode.phone}
              onPersonalOrigin={setPersonalOrigin}
              personalOrigin={personalOrigin}
              launcherId={launcherId}
              heading={heading}
              elevation={elevation}
              power={power}
              phoneCameraHeading={direction.phoneCameraHeading}
              onCommitPull={direction.commitPull}
              planning={planner.planning}
              planningMessage={planner.message}
              motionEnabled={aim.enabled}
              motionTracking={aim.tracking}
              automaticLoft={automaticLoft}
              motionMessage={aim.status}
              reference={aim.reference}
              onReference={aim.setReference}
              onCalibrate={aim.calibrate}
              calibrator={aim.calibrator}
              name={name}
              onName={rename}
              onSettings={publish}
              onCostume={(costumeId) => {
                connectionRef.current?.send({ kind: "costume", costumeId });
              }}
              onObserve={(observing) => {
                if (observing) {
                  storeRoomPick(code, id);
                  aim.disable();
                }
                connectionRef.current?.send({ kind: "observer", observing });
              }}
              lobbyStartDeadline={() => connectionRef.current?.lobbyStartDeadline(state)}
              onStart={() => {
                if (!lobbyDevices.blocked && view.me)
                  startLobbyGame(state, id, connectionRef, takeSeed, setConnection);
              }}
              onLauncher={(value) => {
                planner.clear();
                if (elevation >= 0)
                  setPower((previous) => pullAfterLauncherSwitch(launcherId, value, previous));
                setLauncherId(value);
              }}
              onHeading={onHeading}
              onElevation={onElevation}
              onPower={(value) => {
                planner.clear();
                setPower(value);
              }}
              onFire={(value) => {
                void fire(value, { heading, elevation }, !automaticLoft);
              }}
              onMotion={mode.toggleOn(direction.startPhone, power)}
              onMotionOff={mode.withDrag(direction.turnOff)}
              onReveal={() => {
                if (canContinueEarly(state, Date.now())) {
                  connectionRef.current?.send({ kind: "early", round: state.round });
                }
              }}
              onNext={() => connectionRef.current?.nextRound(state.round)}
              onTriviaReplay={(replay) => connectionRef.current?.replayTrivia(state.round, replay)}
              onReviewReady={(ready) => connectionRef.current?.review(state.round, ready)}
              court={court}
              courtSolo={solo}
              onSabotage={(sabotage) => {
                connectionRef.current?.sendSabotage(sabotage);
              }}
            />
          </RoomAux>
        )}
      </main>
    </>
  );
}
